;; OpenScholar Publication Contract
;; Clarity v2
;; Handles submission, timestamping, versioning, and management of research papers on-chain

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-PAPER-ID u101)
(define-constant ERR-PAPER-ALREADY-EXISTS u102)
(define-constant ERR-INVALID-HASH u103)
(define-constant ERR-INVALID-METADATA u104)
(define-constant ERR-INVALID-STATUS u105)
(define-constant ERR-PAPER-NOT-FOUND u106)
(define-constant ERR-NOT-PAPER-AUTHOR u107)
(define-constant ERR-PAUSED u108)
(define-constant ERR-ZERO-ADDRESS u109)
(define-constant ERR-VERSION-MISMATCH u110)
(define-constant ERR-INVALID-VERSION u111)

;; Paper statuses
(define-constant STATUS-SUBMITTED "submitted")
(define-constant STATUS-IN-REVIEW "in-review")
(define-constant STATUS-REVIEWED "reviewed")
(define-constant STATUS-PUBLISHED "published")
(define-constant STATUS-WITHDRAWN "withdrawn")

;; Contract state
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var next-paper-id uint u1)

;; Paper structure
(define-map papers uint 
  {
    hash: (string-ascii 64),        ;; IPFS hash or similar
    metadata: (string-utf8 1024),   ;; JSON metadata: title, abstract, keywords, etc.
    author: principal,
    timestamp: uint,
    status: (string-ascii 32),
    version: uint
  }
)

;; Paper versions map: paper-id -> version -> hash
(define-map paper-versions 
  { paper-id: uint, version: uint } 
  (string-ascii 64)
)

;; Authors' papers: author -> list of paper-ids
(define-map author-papers principal (list 100 uint))

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: validate hash
(define-private (validate-hash (hash (string-ascii 64)))
  (and (> (len hash) u0) (<= (len hash) u64))
)

;; Private helper: validate metadata
(define-private (validate-metadata (metadata (string-utf8 1024)))
  (> (len metadata) u0)
)

;; Private helper: validate status
(define-private (validate-status (status (string-ascii 32)))
  (or 
    (is-eq status STATUS-SUBMITTED)
    (is-eq status STATUS-IN-REVIEW)
    (is-eq status STATUS-REVIEWED)
    (is-eq status STATUS-PUBLISHED)
    (is-eq status STATUS-WITHDRAWN)
  )
)

;; Private helper: is-paper-author (paper-id author)
(define-private (is-paper-author (paper-id uint) (author principal))
  (match (map-get? papers paper-id)
    paper (is-eq (get author paper) author)
    false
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

;; Submit a new paper
(define-public (submit-paper (hash (string-ascii 64)) (metadata (string-utf8 1024)))
  (begin
    (ensure-not-paused)
    (asserts! (validate-hash hash) (err ERR-INVALID-HASH))
    (asserts! (validate-metadata metadata) (err ERR-INVALID-METADATA))
    (let ((paper-id (var-get next-paper-id)))
      (map-set papers paper-id 
        {
          hash: hash,
          metadata: metadata,
          author: tx-sender,
          timestamp: block-height,
          status: STATUS-SUBMITTED,
          version: u1
        }
      )
      (map-set paper-versions {paper-id: paper-id, version: u1} hash)
      (map-set author-papers tx-sender 
        (unwrap! (as-max-len? (append (default-to (list ) (map-get? author-papers tx-sender)) paper-id) u100) (err ERR-NOT-AUTHORIZED))
      )
      (var-set next-paper-id (+ paper-id u1))
      (print { event: "paper-submitted", paper-id: paper-id, author: tx-sender })
      (ok paper-id)
    )
  )
)

;; Update paper status (admin or integrated contract only)
(define-public (update-paper-status (paper-id uint) (new-status (string-ascii 32)))
  (begin
    (ensure-not-paused)
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED)) ;; For now, admin; later integrate with review contract
    (asserts! (validate-status new-status) (err ERR-INVALID-STATUS))
    (match (map-get? papers paper-id)
      paper 
        (begin
          (map-set papers paper-id (merge paper { status: new-status }))
          (print { event: "status-updated", paper-id: paper-id, new-status: new-status })
          (ok true)
        )
      (err ERR-PAPER-NOT-FOUND)
    )
  )
)

;; Submit a new version of the paper
(define-public (submit-paper-version (paper-id uint) (new-hash (string-ascii 64)) (new-metadata (string-utf8 1024)))
  (begin
    (ensure-not-paused)
    (asserts! (validate-hash new-hash) (err ERR-INVALID-HASH))
    (asserts! (validate-metadata new-metadata) (err ERR-INVALID-METADATA))
    (match (map-get? papers paper-id)
      paper 
        (begin
          (asserts! (is-paper-author paper-id tx-sender) (err ERR-NOT-PAPER-AUTHOR))
          (asserts! (is-eq (get status paper) STATUS-SUBMITTED) (err ERR-INVALID-STATUS)) ;; Only update if not published
          (let ((new-version (+ (get version paper) u1)))
            (map-set papers paper-id 
              (merge paper 
                {
                  hash: new-hash,
                  metadata: new-metadata,
                  version: new-version,
                  timestamp: block-height
                }
              )
            )
            (map-set paper-versions {paper-id: paper-id, version: new-version} new-hash)
            (print { event: "version-submitted", paper-id: paper-id, version: new-version, author: tx-sender })
            (ok new-version)
          )
        )
      (err ERR-PAPER-NOT-FOUND)
    )
  )
)

;; Withdraw a paper (author only, if not published)
(define-public (withdraw-paper (paper-id uint))
  (begin
    (ensure-not-paused)
    (match (map-get? papers paper-id)
      paper 
        (begin
          (asserts! (is-paper-author paper-id tx-sender) (err ERR-NOT-PAPER-AUTHOR))
          (asserts! (not (is-eq (get status paper) STATUS-PUBLISHED)) (err ERR-INVALID-STATUS))
          (map-set papers paper-id (merge paper { status: STATUS-WITHDRAWN }))
          (print { event: "paper-withdrawn", paper-id: paper-id, author: tx-sender })
          (ok true)
        )
      (err ERR-PAPER-NOT-FOUND)
    )
  )
)

;; Read-only: get paper details
(define-read-only (get-paper (paper-id uint))
  (ok (map-get? papers paper-id))
)

;; Read-only: get paper version hash
(define-read-only (get-paper-version (paper-id uint) (version uint))
  (ok (map-get? paper-versions {paper-id: paper-id, version: version}))
)

;; Read-only: get author's papers
(define-read-only (get-author-papers (author principal))
  (ok (default-to (list ) (map-get? author-papers author)))
)

;; Read-only: get next paper id
(define-read-only (get-next-paper-id)
  (ok (var-get next-paper-id))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)

;; Read-only: get paper count (approximate via next-id)
(define-read-only (get-paper-count)
  (ok (- (var-get next-paper-id) u1))
)

