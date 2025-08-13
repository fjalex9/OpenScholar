;; OpenScholar Peer Review Contract
;; Clarity v2
;; Manages decentralized peer review, reviewer assignment, and reward distribution

(define-constant ERR-NOT-AUTHORIZED u200)
(define-constant ERR-INVALID-PAPER-ID u201)
(define-constant ERR-PAPER-NOT-IN-REVIEW u202)
(define-constant ERR-REVIEWER-ALREADY-ASSIGNED u203)
(define-constant ERR-INVALID-REVIEW-HASH u204)
(define-constant ERR-INVALID-SCORE u205)
(define-constant ERR-REVIEW-NOT-FOUND u206)
(define-constant ERR-NOT-REVIEWER u207)
(define-constant ERR-PAUSED u208)
(define-constant ERR-ZERO-ADDRESS u209)
(define-constant ERR-INSUFFICIENT-REWARDS u210)
(define-constant ERR-REVIEW-PERIOD-EXPIRED u211)
(define-constant ERR-TOO-MANY-REVIEWERS u212)

;; Constants
(define-constant MAX-REVIEWERS-PER-PAPER u3)
(define-constant REVIEW-PERIOD-BLOCKS u1440) ;; ~10 days at 10min/block
(define-constant MIN-REVIEW-SCORE u0)
(define-constant MAX-REVIEW-SCORE u100)
(define-constant REWARD-PER-REVIEW u1000) ;; 1000 micro-tokens (adjust as needed)
(define-constant CONTRACT_ADDRESS (as-contract tx-sender))

;; Contract state
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var reward-token principal 'SP000000000000000000002Q6VF78) ;; Placeholder for token contract
(define-data-var total-rewards-distributed uint u0)

;; Data maps
(define-map reviews 
  { paper-id: uint, reviewer: principal } 
  {
    review-hash: (string-ascii 64), ;; IPFS hash of review content
    score: uint,                    ;; Review score (0-100)
    timestamp: uint,                ;; Block height of submission
    rewarded: bool                 ;; Has reward been distributed?
  }
)

(define-map paper-reviewers 
  uint 
  (list MAX-REVIEWERS-PER-PAPER principal)
)

(define-map reviewer-reputation principal uint)

;; Integration with Publication Contract
(define-data-var publication-contract principal 'SP000000000000000000002Q6VF78) ;; Placeholder

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: validate review hash
(define-private (validate-review-hash (hash (string-ascii 64)))
  (and (> (len hash) u0) (<= (len hash) u64))
)

;; Private helper: validate score
(define-private (validate-score (score uint))
  (and (>= score MIN-REVIEW-SCORE) (<= score MAX-REVIEW-SCORE))
)

;; Private helper: check paper status
(define-private (check-paper-status (paper-id uint))
  (let ((paper (unwrap! (contract-call? (var-get publication-contract) get-paper paper-id) (err ERR-INVALID-PAPER-ID))))
    (asserts! (is-eq (get status paper) "in-review") (err ERR-PAPER-NOT-IN-REVIEW))
    true
  )
)

;; Private helper: check review period
(define-private (check-review-period (paper-id uint))
  (let ((paper (unwrap! (contract-call? (var-get publication-contract) get-paper paper-id) (err ERR-INVALID-PAPER-ID))))
    (asserts! (<= (- block-height (get timestamp paper)) REVIEW-PERIOD-BLOCKS) (err ERR-REVIEW-PERIOD-EXPIRED))
    true
  )
)

;; Transfer admin rights
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-admin 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (var-set admin new-admin)
    (ok true)
  )
)

;; Pause/unpause the contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (ok pause)
  )
)

;; Set publication contract address
(define-public (set-publication-contract (new-contract principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-contract 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (var-set publication-contract new-contract)
    (ok true)
  )
)

;; Set reward token contract
(define-public (set-reward-token (token-contract principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq token-contract 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (var-set reward-token token-contract)
    (ok true)
  )
)

;; Assign reviewer to a paper
(define-public (assign-reviewer (paper-id uint) (reviewer principal))
  (begin
    (ensure-not-paused)
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED)) ;; Later integrate reputation-based assignment
    (asserts! (not (is-eq reviewer 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (asserts! (check-paper-status paper-id) (err ERR-PAPER-NOT-IN-REVIEW))
    (let ((current-reviewers (default-to (list ) (map-get? paper-reviewers paper-id))))
      (asserts! (< (len current-reviewers) MAX-REVIEWERS-PER-PAPER) (err ERR-TOO-MANY-REVIEWERS))
      (asserts! (not (is-some (index-of current-reviewers reviewer))) (err ERR-REVIEWER-ALREADY-ASSIGNED))
      (map-set paper-reviewers paper-id 
        (unwrap! (as-max-len? (append current-reviewers reviewer) MAX-REVIEWERS-PER-PAPER) (err ERR-TOO-MANY-REVIEWERS))
      )
      (print { event: "reviewer-assigned", paper-id: paper-id, reviewer: reviewer })
      (ok true)
    )
  )
)

;; Submit a review
(define-public (submit-review (paper-id uint) (review-hash (string-ascii 64)) (score uint))
  (begin
    (ensure-not-paused)
    (asserts! (validate-review-hash review-hash) (err ERR-INVALID-REVIEW-HASH))
    (asserts! (validate-score score) (err ERR-INVALID-SCORE))
    (asserts! (check-paper-status paper-id) (err ERR-PAPER-NOT-IN-REVIEW))
    (asserts! (check-review-period paper-id) (err ERR-REVIEW-PERIOD-EXPIRED))
    (let ((reviewers (default-to (list ) (map-get? paper-reviewers paper-id))))
      (asserts! (is-some (index-of reviewers tx-sender)) (err ERR-NOT-REVIEWER))
      (map-set reviews { paper-id: paper-id, reviewer: tx-sender }
        {
          review-hash: review-hash,
          score: score,
          timestamp: block-height,
          rewarded: false
        }
      )
      (print { event: "review-submitted", paper-id: paper-id, reviewer: tx-sender, score: score })
      (ok true)
    )
  )
)

;; Distribute reward to reviewer
(define-public (distribute-reward (paper-id uint) (reviewer principal))
  (begin
    (ensure-not-paused)
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED)) ;; Later integrate with treasury contract
    (match (map-get? reviews { paper-id: paper-id, reviewer: reviewer })
      review
        (begin
          (asserts! (not (get rewarded review)) (err ERR-NOT-AUTHORIZED))
          ;; Mock token transfer; integrate with actual token contract
          (try! (contract-call? (var-get reward-token) transfer REWARD-PER-REVIEW CONTRACT_ADDRESS reviewer none))
          (map-set reviews { paper-id: paper-id, reviewer: reviewer }
            (merge review { rewarded: true })
          )
          (var-set total-rewards-distributed (+ (var-get total-rewards-distributed) REWARD-PER-REVIEW))
          ;; Update reputation
          (map-set reviewer-reputation reviewer 
            (+ (default-to u0 (map-get? reviewer-reputation reviewer)) (/ (* (get score review) u10) u100))
          )
          (print { event: "reward-distributed", paper-id: paper-id, reviewer: reviewer, amount: REWARD-PER-REVIEW })
          (ok true)
        )
      (err ERR-REVIEW-NOT-FOUND)
    )
  )
)

;; Read-only: get review details
(define-read-only (get-review (paper-id uint) (reviewer principal))
  (ok (map-get? reviews { paper-id: paper-id, reviewer: reviewer }))
)

;; Read-only: get paper reviewers
(define-read-only (get-paper-reviewers (paper-id uint))
  (ok (default-to (list ) (map-get? paper-reviewers paper-id)))
)

;; Read-only: get reviewer reputation
(define-read-only (get-reviewer-reputation (reviewer principal))
  (ok (default-to u0 (map-get? reviewer-reputation reviewer)))
)

;; Read-only: get total rewards distributed
(define-read-only (get-total-rewards-distributed)
  (ok (var-get total-rewards-distributed))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)