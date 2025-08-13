# OpenScholar

A decentralized academic publishing platform built on Web3 principles to democratize research publication, incentivize peer review, and ensure transparent access to scholarly work. OpenScholar uses the Stacks blockchain and Clarity smart contracts to create a fair, open, and rewarding ecosystem for researchers, reviewers, and readers.

---

## Overview

OpenScholar addresses the inefficiencies of traditional academic publishing by providing a decentralized platform where researchers can publish papers, reviewers are rewarded for their contributions, and readers can access research transparently. The platform uses 3-5 smart contracts to manage the core functionalities:

1. **Publication Contract** – Handles submission, timestamping, and storage of research papers on-chain.
2. **Peer Review Contract** – Manages decentralized peer review processes and rewards reviewers with tokens.
3. **Access Control Contract** – Controls access to published papers, allowing free or token-based access.
4. **Reputation Contract** – Tracks and rewards reviewer and author credibility based on contributions.
5. **Treasury Contract** – Manages funds for reviewer rewards and platform operations.

---

## Problem Addressed

Traditional academic publishing is plagued by:
- **Centralized control**: Publishers gatekeep access, charge high fees, and control distribution.
- **Lack of reviewer incentives**: Peer reviewers are often unpaid, leading to delays and bias.
- **Paywalls**: Research is locked behind expensive subscriptions, limiting access for independent researchers and institutions in developing regions.
- **Opacity**: Lack of transparency in review processes and publication decisions.

OpenScholar solves these issues by:
- Decentralizing publication and review processes.
- Rewarding reviewers with tokens for timely, quality reviews.
- Providing transparent access to research with flexible payment models.
- Ensuring immutable records of submissions and reviews on the blockchain.

---

## Features

- **Decentralized Publishing**: Researchers submit papers on-chain, timestamped for provenance.
- **Incentivized Peer Review**: Reviewers earn tokens for completing reviews, weighted by quality and timeliness.
- **Flexible Access**: Readers can access papers for free (if open-access) or pay a small token fee, with revenue shared with authors.
- **Reputation System**: Authors and reviewers build on-chain reputations based on contributions, enhancing trust.
- **Transparent Treasury**: Funds from access fees are managed transparently, with automated payouts to reviewers and authors.

---

## Smart Contracts

### Publication Contract
- **Functionality**:
  - Allows researchers to submit papers (metadata and content hash stored on-chain).
  - Timestamps submissions to prove originality and prevent plagiarism.
  - Links papers to the peer review contract for review assignment.
- **Key Functions**:
  - `submit-paper(paper-hash: string, metadata: string)`: Submits a paper with its IPFS hash and metadata.
  - `get-paper(paper-id: uint)`: Retrieves paper details.
  - `update-paper-status(paper-id: uint, status: string)`: Updates paper status (e.g., "submitted", "reviewed", "published").

### Peer Review Contract
- **Functionality**:
  - Assigns reviewers to papers based on expertise (via reputation scores).
  - Tracks review submissions and rewards reviewers with tokens.
  - Ensures anonymity and fairness in reviews.
- **Key Functions**:
  - `assign-reviewer(paper-id: uint, reviewer: principal)`: Assigns a reviewer to a paper.
  - `submit-review(paper-id: uint, review-hash: string, score: uint)`: Submits a review with a quality score.
  - `distribute-reward(paper-id: uint, reviewer: principal)`: Pays reviewers based on review quality.

### Access Control Contract
- **Functionality**:
  - Manages access to published papers (free or token-based).
  - Distributes access fees to authors and the treasury.
  - Tracks access history for transparency.
- **Key Functions**:
  - `access-paper(paper-id: uint, payment: uint)`: Grants access to a paper after payment (if required).
  - `set-access-type(paper-id: uint, access-type: string)`: Sets paper access as "free" or "paid".
  - `distribute-access-fees(paper-id: uint)`: Splits fees between authors and treasury.

### Reputation Contract
- **Functionality**:
  - Tracks reputation scores for authors (based on paper quality) and reviewers (based on review quality/timeliness).
  - Uses scores to prioritize reviewer assignments and author credibility.
- **Key Functions**:
  - `update-reputation(principal: principal, score-delta: int)`: Updates reputation score.
  - `get-reputation(principal: principal)`: Retrieves reputation score.
  - `rank-reviewers(paper-id: uint)`: Ranks eligible reviewers by reputation.

### Treasury Contract
- **Functionality**:
  - Manages platform funds (from access fees) and automates payouts to reviewers and authors.
  - Ensures transparent fund allocation.
- **Key Functions**:
  - `deposit-funds(amount: uint)`: Deposits access fees into the treasury.
  - `distribute-payouts(paper-id: uint)`: Distributes funds to reviewers and authors.
  - `get-treasury-balance()`: Returns current treasury balance.

---

## Installation

1. Install [Clarinet CLI](https://docs.hiro.so/clarinet/getting-started):
   ```bash
   npm install -g @hirosystems/clarinet
   ```
2. Clone this repository:
   ```bash
   git clone https://github.com/yourusername/openscholar.git
   ```
3. Install dependencies:
   ```bash
   cd openscholar
   npm install
   ```
4. Run tests:
   ```bash
   clarinet test
   ```
5. Deploy contracts to Stacks testnet:
   ```bash
   clarinet deploy --testnet
   ```

---

## Usage

1. **Submit a Paper**: Authors submit their paper’s IPFS hash and metadata via the Publication Contract.
2. **Assign Reviewers**: The Peer Review Contract assigns reviewers based on reputation scores.
3. **Submit Reviews**: Reviewers submit anonymized reviews, earning tokens upon completion.
4. **Publish and Access**: Once reviewed, papers are published. Readers access them via the Access Control Contract, paying tokens if required.
5. **Reputation and Payouts**: The Reputation Contract updates scores, and the Treasury Contract distributes funds transparently.

Refer to individual contract documentation for detailed function calls and parameters.

---

## Example Workflow

1. Alice submits a paper (IPFS hash: `Qm...`) via `submit-paper`.
2. The Peer Review Contract assigns Bob and Charlie (high-reputation reviewers) to review the paper.
3. Bob submits a review with a score of 85/100, earning 10 tokens via `distribute-reward`.
4. The paper is published with paid access (0.1 STX). Dave pays to access it via `access-paper`.
5. Fees are split: 70% to Alice, 30% to the treasury via `distribute-access-fees`.
6. Bob’s reputation score increases for his quality review.

---

## Why Clarity?

Clarity is used for its:
- **Predictability**: No unexpected behaviors due to explicit execution paths.
- **Security**: Public functions and read-only guarantees reduce vulnerabilities.
- **Transparency**: All contract logic is auditable on the Stacks blockchain.
- **Integration**: Native support for Stacks’ Bitcoin-anchored security.

---

## License

MIT License
