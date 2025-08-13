import { describe, it, expect, beforeEach } from "vitest";

interface Review {
  reviewHash: string;
  score: bigint;
  timestamp: bigint;
  rewarded: boolean;
}

interface MockContract {
  admin: string;
  paused: boolean;
  rewardToken: string;
  totalRewardsDistributed: bigint;
  reviews: Map<string, Review>;
  paperReviewers: Map<bigint, string[]>;
  reviewerReputation: Map<string, bigint>;
  publicationContract: string;
  MAX_REVIEWERS_PER_PAPER: bigint;
  REWARD_PER_REVIEW: bigint;
  REVIEW_PERIOD_BLOCKS: bigint;

  isAdmin(caller: string): boolean;
  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number };
  setPublicationContract(caller: string, newContract: string): { value: boolean } | { error: number };
  assignReviewer(caller: string, paperId: bigint, reviewer: string): { value: boolean } | { error: number };
  submitReview(caller: string, paperId: bigint, reviewHash: string, score: bigint): { value: boolean } | { error: number };
  distributeReward(caller: string, paperId: bigint, reviewer: string): { value: boolean } | { error: number };
  getReview(paperId: bigint, reviewer: string): { value: Review | undefined };
  getPaperReviewers(paperId: bigint): { value: string[] };
  getReviewerReputation(reviewer: string): { value: bigint };
}

const mockPublicationContract = {
  papers: new Map<bigint, { status: string; timestamp: bigint }>(),
  setPaper(paperId: bigint, status: string, timestamp: bigint) {
    this.papers.set(paperId, { status, timestamp });
  },
  getPaper(paperId: bigint) {
    const paper = this.papers.get(paperId);
    return paper ? { value: paper } : { error: 201 };
  },
};

const mockTokenContract = {
  transfer(amount: bigint, from: string, to: string, memo: any) {
    return { value: true };
  },
};

const mockContract: MockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  rewardToken: "ST_TOKEN_CONTRACT",
  totalRewardsDistributed: 0n,
  reviews: new Map(),
  paperReviewers: new Map(),
  reviewerReputation: new Map(),
  publicationContract: "ST_PUBLICATION_CONTRACT",
  MAX_REVIEWERS_PER_PAPER: 3n,
  REWARD_PER_REVIEW: 1000n,
  REVIEW_PERIOD_BLOCKS: 1440n,

  isAdmin(caller: string) {
    return caller === this.admin;
  },

  setPaused(caller: string, pause: boolean) {
    if (!this.isAdmin(caller)) return { error: 200 };
    this.paused = pause;
    return { value: pause };
  },

  setPublicationContract(caller: string, newContract: string) {
    if (!this.isAdmin(caller)) return { error: 200 };
    if (newContract === "SP000000000000000000002Q6VF78") return { error: 209 };
    this.publicationContract = newContract;
    return { value: true };
  },

  assignReviewer(caller: string, paperId: bigint, reviewer: string) {
    if (this.paused) return { error: 208 };
    if (!this.isAdmin(caller)) return { error: 200 };
    if (reviewer === "SP000000000000000000002Q6VF78") return { error: 209 };
    const paper = mockPublicationContract.getPaper(paperId);
    if ("error" in paper) return { error: 201 };
    if (paper.value.status !== "in-review") return { error: 202 };
    const reviewers = this.paperReviewers.get(paperId) || [];
    if (reviewers.length >= Number(this.MAX_REVIEWERS_PER_PAPER)) return { error: 212 };
    if (reviewers.includes(reviewer)) return { error: 203 };
    reviewers.push(reviewer);
    this.paperReviewers.set(paperId, reviewers);
    return { value: true };
  },

  submitReview(caller: string, paperId: bigint, reviewHash: string, score: bigint) {
    if (this.paused) return { error: 208 };
    if (reviewHash.length === 0 || reviewHash.length > 64) return { error: 204 };
    if (score < 0n || score > 100n) return { error: 205 };
    const paper = mockPublicationContract.getPaper(paperId);
    if ("error" in paper) return { error: 201 };
    if (paper.value.status !== "in-review") return { error: 202 };
    if (Number(100n - paper.value.timestamp) > Number(this.REVIEW_PERIOD_BLOCKS)) return { error: 211 };
    const reviewers = this.paperReviewers.get(paperId) || [];
    if (!reviewers.includes(caller)) return { error: 207 };
    const reviewKey = JSON.stringify({ paperId: paperId.toString(), reviewer: caller });
    this.reviews.set(reviewKey, { reviewHash, score, timestamp: 100n, rewarded: false });
    return { value: true };
  },

  distributeReward(caller: string, paperId: bigint, reviewer: string) {
    if (this.paused) return { error: 208 };
    if (!this.isAdmin(caller)) return { error: 200 };
    const reviewKey = JSON.stringify({ paperId: paperId.toString(), reviewer });
    const review = this.reviews.get(reviewKey);
    if (!review) return { error: 206 };
    if (review.rewarded) return { error: 200 };
    const tokenTransfer = mockTokenContract.transfer(this.REWARD_PER_REVIEW, this.admin, reviewer, null);
    if ("error" in tokenTransfer) return { error: 210 };
    review.rewarded = true;
    this.reviews.set(reviewKey, review);
    this.totalRewardsDistributed += this.REWARD_PER_REVIEW;
    this.reviewerReputation.set(reviewer, (this.reviewerReputation.get(reviewer) || 0n) + (review.score / 10n));
    return { value: true };
  },

  getReview(paperId: bigint, reviewer: string) {
    const reviewKey = JSON.stringify({ paperId: paperId.toString(), reviewer });
    return { value: this.reviews.get(reviewKey) };
  },

  getPaperReviewers(paperId: bigint) {
    return { value: this.paperReviewers.get(paperId) || [] };
  },

  getReviewerReputation(reviewer: string) {
    return { value: this.reviewerReputation.get(reviewer) || 0n };
  },
};

describe("OpenScholar Peer Review Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.paused = false;
    mockContract.totalRewardsDistributed = 0n;
    mockContract.reviews = new Map();
    mockContract.paperReviewers = new Map();
    mockContract.reviewerReputation = new Map();
    mockPublicationContract.papers = new Map();
  });

  it("should assign a reviewer to a paper", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    const result = mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(result).toEqual({ value: true });
    expect(mockContract.getPaperReviewers(1n).value).toEqual(["ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC"]);
  });

  it("should prevent assigning reviewer to non-existent paper", () => {
    const result = mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(result).toEqual({ error: 201 });
  });

  it("should prevent assigning same reviewer twice", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    const result = mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(result).toEqual({ error: 203 });
  });

  it("should allow reviewer to submit a review", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    const result = mockContract.submitReview("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "QmReviewHash", 85n);
    expect(result).toEqual({ value: true });
    const review =	mockContract.getReview(1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC").value;
    expect(review?.reviewHash).toBe("QmReviewHash");
    expect(review?.score).toBe(85n);
    expect(review?.rewarded).toBe(false);
  });

  it("should prevent review submission with invalid hash", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    const result = mockContract.submitReview("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "", 85n);
    expect(result).toEqual({ error: 204 });
  });

  it("should prevent review submission by non-assigned reviewer", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    const result = mockContract.submitReview("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "QmReviewHash", 85n);
    expect(result).toEqual({ error: 207 });
  });

  it("should distribute reward to reviewer", () => {
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    mockContract.submitReview("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "QmReviewHash", 85n);
    const result = mockContract.distributeReward(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(result).toEqual({ value: true });
    const review = mockContract.getReview(1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC").value;
    expect(review?.rewarded).toBe(true);
    expect(mockContract.getReviewerReputation("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC").value).toBe(8n); // 85/10
    expect(mockContract.totalRewardsDistributed).toBe(1000n);
  });

  it("should prevent reward distribution for non-existent review", () => {
    const result = mockContract.distributeReward(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(result).toEqual({ error: 206 });
  });

  it("should prevent actions when paused", () => {
    mockContract.setPaused(mockContract.admin, true);
    mockPublicationContract.setPaper(1n, "in-review", 100n);
    const assignResult = mockContract.assignReviewer(mockContract.admin, 1n, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(assignResult).toEqual({ error: 208 });
    const submitResult = mockContract.submitReview("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "QmReviewHash", 85n);
    expect(submitResult).toEqual({ error: 208 });
  });
});