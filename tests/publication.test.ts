import { describe, it, expect, beforeEach } from "vitest";

interface Paper {
  hash: string;
  metadata: string;
  author: string;
  timestamp: bigint;
  status: string;
  version: bigint;
}

interface MockContract {
  admin: string;
  paused: boolean;
  nextPaperId: bigint;
  papers: Map<bigint, Paper>;
  paperVersions: Map<string, string>; // JSON.stringify({paperId, version}) as key
  authorPapers: Map<string, bigint[]>;
  STATUS_SUBMITTED: string;

  isAdmin(caller: string): boolean;
  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number };
  submitPaper(caller: string, hash: string, metadata: string): { value: bigint } | { error: number };
  updatePaperStatus(caller: string, paperId: bigint, newStatus: string): { value: boolean } | { error: number };
  submitPaperVersion(caller: string, paperId: bigint, newHash: string, newMetadata: string): { value: bigint } | { error: number };
  withdrawPaper(caller: string, paperId: bigint): { value: boolean } | { error: number };
  getPaper(paperId: bigint): { value: Paper | undefined };
  getPaperVersion(paperId: bigint, version: bigint): { value: string | undefined };
  getAuthorPapers(author: string): { value: bigint[] };
}

const mockContract: MockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  nextPaperId: 1n,
  papers: new Map<bigint, Paper>(),
  paperVersions: new Map<string, string>(),
  authorPapers: new Map<string, bigint[]>(),
  STATUS_SUBMITTED: "submitted",

  isAdmin(caller: string) {
    return caller === this.admin;
  },

  setPaused(caller: string, pause: boolean) {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.paused = pause;
    return { value: pause };
  },

  submitPaper(caller: string, hash: string, metadata: string) {
    if (this.paused) return { error: 108 };
    if (hash.length === 0 || hash.length > 64) return { error: 103 };
    if (metadata.length === 0) return { error: 104 };
    const paperId = this.nextPaperId;
    this.papers.set(paperId, {
      hash,
      metadata,
      author: caller,
      timestamp: 100n, // Mock block-height
      status: this.STATUS_SUBMITTED,
      version: 1n,
    });
    const versionKey = JSON.stringify({ paperId: paperId.toString(), version: "1" });
    this.paperVersions.set(versionKey, hash);
    const authorPaps = this.authorPapers.get(caller) || [];
    authorPaps.push(paperId);
    this.authorPapers.set(caller, authorPaps);
    this.nextPaperId += 1n;
    return { value: paperId };
  },

  updatePaperStatus(caller: string, paperId: bigint, newStatus: string) {
    if (this.paused) return { error: 108 };
    if (!this.isAdmin(caller)) return { error: 100 };
    const paper = this.papers.get(paperId);
    if (!paper) return { error: 106 };
    paper.status = newStatus;
    this.papers.set(paperId, paper);
    return { value: true };
  },

  submitPaperVersion(caller: string, paperId: bigint, newHash: string, newMetadata: string) {
    if (this.paused) return { error: 108 };
    if (newHash.length === 0 || newHash.length > 64) return { error: 103 };
    if (newMetadata.length === 0) return { error: 104 };
    const paper = this.papers.get(paperId);
    if (!paper) return { error: 106 };
    if (paper.author !== caller) return { error: 107 };
    if (paper.status !== this.STATUS_SUBMITTED) return { error: 105 };
    const newVersion = paper.version + 1n;
    paper.hash = newHash;
    paper.metadata = newMetadata;
    paper.version = newVersion;
    paper.timestamp = 101n; // Updated mock timestamp
    this.papers.set(paperId, paper);
    const versionKey = JSON.stringify({ paperId: paperId.toString(), version: newVersion.toString() });
    this.paperVersions.set(versionKey, newHash);
    return { value: newVersion };
  },

  withdrawPaper(caller: string, paperId: bigint) {
    if (this.paused) return { error: 108 };
    const paper = this.papers.get(paperId);
    if (!paper) return { error: 106 };
    if (paper.author !== caller) return { error: 107 };
    if (paper.status === "published") return { error: 105 };
    paper.status = "withdrawn";
    this.papers.set(paperId, paper);
    return { value: true };
  },

  getPaper(paperId: bigint) {
    return { value: this.papers.get(paperId) };
  },

  getPaperVersion(paperId: bigint, version: bigint) {
    const versionKey = JSON.stringify({ paperId: paperId.toString(), version: version.toString() });
    return { value: this.paperVersions.get(versionKey) };
  },

  getAuthorPapers(author: string) {
    return { value: this.authorPapers.get(author) || [] };
  },
};

describe("OpenScholar Publication Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.paused = false;
    mockContract.nextPaperId = 1n;
    mockContract.papers = new Map();
    mockContract.paperVersions = new Map();
    mockContract.authorPapers = new Map();
  });

  it("should submit a new paper", () => {
    const result = mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test Paper'}");
    expect(result).toEqual({ value: 1n });
    const paper = mockContract.getPaper(1n).value;
    expect(paper?.hash).toBe("QmHash123");
    expect(paper?.author).toBe("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC");
    expect(paper?.status).toBe("submitted");
    expect(paper?.version).toBe(1n);
    expect(mockContract.getAuthorPapers("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC").value).toEqual([1n]);
  });

  it("should prevent submission with invalid hash", () => {
    const result = mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "", "{title: 'Test'}");
    expect(result).toEqual({ error: 103 });
  });

  it("should prevent submission with invalid metadata", () => {
    const result = mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "");
    expect(result).toEqual({ error: 104 });
  });

  it("should update paper status by admin", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.updatePaperStatus(mockContract.admin, 1n, "in-review");
    expect(result).toEqual({ value: true });
    const paper = mockContract.getPaper(1n).value;
    expect(paper?.status).toBe("in-review");
  });

  it("should prevent status update by non-admin", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.updatePaperStatus("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 1n, "in-review");
    expect(result).toEqual({ error: 100 });
  });

  it("should submit a new paper version by author", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.submitPaperVersion("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n, "QmNewHash", "{title: 'Updated Test'}");
    expect(result).toEqual({ value: 2n });
    const paper = mockContract.getPaper(1n).value;
    expect(paper?.hash).toBe("QmNewHash");
    expect(paper?.version).toBe(2n);
    expect(mockContract.getPaperVersion(1n, 2n).value).toBe("QmNewHash");
  });

  it("should prevent version submission by non-author", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.submitPaperVersion("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 1n, "QmNewHash", "{title: 'Updated'}");
    expect(result).toEqual({ error: 107 });
  });

  it("should withdraw paper by author", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.withdrawPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", 1n);
    expect(result).toEqual({ value: true });
    const paper = mockContract.getPaper(1n).value;
    expect(paper?.status).toBe("withdrawn");
  });

  it("should prevent withdrawal by non-author", () => {
    mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    const result = mockContract.withdrawPaper("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 1n);
    expect(result).toEqual({ error: 107 });
  });

  it("should not allow actions when paused", () => {
    mockContract.setPaused(mockContract.admin, true);
    const submitResult = mockContract.submitPaper("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XG4CFRXQSC", "QmHash123", "{title: 'Test'}");
    expect(submitResult).toEqual({ error: 108 });
    const updateResult = mockContract.updatePaperStatus(mockContract.admin, 1n, "in-review");
    expect(updateResult).toEqual({ error: 108 });
  });
});