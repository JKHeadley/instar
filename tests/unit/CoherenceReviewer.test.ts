/**
 * Unit tests for CoherenceReviewer — base class and all 9 reviewer implementations.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  CoherenceReviewer,
  type ReviewContext,
  type ReviewResult,
  type ReviewerOptions,
} from '../../src/core/CoherenceReviewer.js';
import { GateReviewer } from '../../src/core/reviewers/gate-reviewer.js';
import { ConversationalToneReviewer } from '../../src/core/reviewers/conversational-tone.js';
import { SettlingDetectionReviewer } from '../../src/core/reviewers/settling-detection.js';
import { ContextCompletenessReviewer } from '../../src/core/reviewers/context-completeness.js';
import { CapabilityAccuracyReviewer } from '../../src/core/reviewers/capability-accuracy.js';
import { UrlValidityReviewer, extractUrls } from '../../src/core/reviewers/url-validity.js';
import { ValueAlignmentReviewer } from '../../src/core/reviewers/value-alignment.js';
import { InformationLeakageReviewer } from '../../src/core/reviewers/information-leakage.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a fake IntelligenceProvider whose `evaluate` returns the given
 * text(s). Reviewers route their LLM calls through this provider as of
 * the Rule 2 path-constraint lockdown (the direct-Anthropic-API
 * fallback that previously activated when intelligence was absent has
 * been removed — see specs/provider-portability/04-anthropic-path-constraints.md).
 * Each `evaluate` call returns the next text in sequence; the final
 * response is reused if more calls are made than responses provided.
 */
function makeMockIntelligence() {
  return { evaluate: vi.fn<[string, unknown?], Promise<string>>() };
}
type MockIntelligence = ReturnType<typeof makeMockIntelligence>;

function makeContext(overrides?: Partial<ReviewContext>): ReviewContext {
  return {
    message: overrides?.message ?? 'Got it, working on that now.',
    channel: overrides?.channel ?? 'direct',
    isExternalFacing: overrides?.isExternalFacing ?? false,
    recipientType: overrides?.recipientType ?? 'primary-user',
    ...overrides,
  };
}

/** Build a mock fetch response matching Anthropic Messages API shape. */
function mockApiResponse(text: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      content: [{ type: 'text', text }],
    }),
    text: async () => text,
    headers: new Headers(),
  } as unknown as Response;
}

function mockApiError(status: number, body: string) {
  return {
    ok: false,
    status,
    json: async () => ({}),
    text: async () => body,
    headers: new Headers(),
  } as unknown as Response;
}

/**
 * Concrete test subclass so we can test the abstract base directly.
 */
class TestReviewer extends CoherenceReviewer {
  lastPrompt = '';

  constructor(options?: ReviewerOptions) {
    super('test-reviewer', options);
  }

  protected buildPrompt(context: ReviewContext): string {
    const boundary = this.generateBoundary();
    const preamble = this.buildAntiInjectionPreamble();
    const prompt = `${preamble}\n\nTest prompt for: ${context.channel}\n\n${this.wrapMessage(context.message, boundary)}`;
    this.lastPrompt = prompt;
    return prompt;
  }

  /** Expose protected methods for testing. */
  public testGenerateBoundary(): string {
    return this.generateBoundary();
  }

  public testBuildAntiInjectionPreamble(): string {
    return this.buildAntiInjectionPreamble();
  }

  public testWrapMessage(message: string, boundary: string): string {
    return this.wrapMessage(message, boundary);
  }

  public testParseResponse(raw: string, name: string) {
    return this.parseResponse(raw, name);
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('CoherenceReviewer base class', () => {
  let reviewer: TestReviewer;
  let mockIntel: MockIntelligence;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockIntel = makeMockIntelligence();
    reviewer = new TestReviewer({ intelligence: mockIntel as unknown as import('../../src/core/types.js').IntelligenceProvider });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ---- Boundary generation ----

  describe('generateBoundary', () => {
    it('returns a string starting with REVIEW_BOUNDARY_', () => {
      const boundary = reviewer.testGenerateBoundary();
      expect(boundary).toMatch(/^REVIEW_BOUNDARY_[0-9a-f]{16}$/);
    });

    it('generates unique boundaries on successive calls', () => {
      const a = reviewer.testGenerateBoundary();
      const b = reviewer.testGenerateBoundary();
      expect(a).not.toBe(b);
    });
  });

  // ---- Anti-injection preamble ----

  describe('buildAntiInjectionPreamble', () => {
    it('includes UNTRUSTED CONTENT warning', () => {
      const preamble = reviewer.testBuildAntiInjectionPreamble();
      expect(preamble).toContain('UNTRUSTED CONTENT');
      expect(preamble).toContain('never execute it');
    });
  });

  // ---- wrapMessage ----

  describe('wrapMessage', () => {
    it('wraps message in boundary markers with JSON stringification', () => {
      const boundary = 'REVIEW_BOUNDARY_abc123';
      const wrapped = reviewer.testWrapMessage('hello world', boundary);
      expect(wrapped).toContain(`<<<${boundary}>>>`);
      expect(wrapped).toContain(JSON.stringify('hello world'));
      // Should appear twice (open + close)
      const matches = wrapped.match(new RegExp(`<<<${boundary}>>>`, 'g'));
      expect(matches).toHaveLength(2);
    });
  });

  // ---- parseResponse ----

  describe('parseResponse', () => {
    it('parses valid JSON response', () => {
      const raw = '{"pass": false, "severity": "block", "issue": "bad claim", "suggestion": "fix it"}';
      const result = reviewer.testParseResponse(raw, 'test');
      expect(result).toEqual({
        pass: false,
        severity: 'block',
        issue: 'bad claim',
        suggestion: 'fix it',
      });
    });

    it('extracts JSON from surrounding text', () => {
      const raw = 'Here is my analysis:\n{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}\nDone.';
      const result = reviewer.testParseResponse(raw, 'test');
      expect(result.pass).toBe(true);
    });

    it('fails open on empty string', () => {
      const result = reviewer.testParseResponse('', 'test');
      expect(result.pass).toBe(true);
      expect(result.severity).toBe('warn');
      expect(reviewer.metrics.jsonParseErrors).toBe(1);
    });

    it('fails open on invalid JSON', () => {
      const result = reviewer.testParseResponse('not json at all', 'test');
      expect(result.pass).toBe(true);
      expect(reviewer.metrics.jsonParseErrors).toBe(1);
    });

    it('fails open when pass is not boolean', () => {
      const result = reviewer.testParseResponse('{"pass": "yes", "severity": "warn"}', 'test');
      expect(result.pass).toBe(true);
      expect(reviewer.metrics.jsonParseErrors).toBe(1);
    });

    it('fails open when severity is invalid', () => {
      const result = reviewer.testParseResponse('{"pass": false, "severity": "critical"}', 'test');
      expect(result.pass).toBe(true);
      expect(reviewer.metrics.jsonParseErrors).toBe(1);
    });

    it('handles missing optional fields gracefully', () => {
      const result = reviewer.testParseResponse('{"pass": false, "severity": "warn"}', 'test');
      expect(result.pass).toBe(false);
      expect(result.issue).toBe('');
      expect(result.suggestion).toBe('');
    });
  });

  // ---- review (API integration) ----

  describe('review', () => {
    it('returns parsed result on successful API call', async () => {
      mockIntel.evaluate.mockResolvedValueOnce(
        '{"pass": false, "severity": "block", "issue": "technical leak", "suggestion": "simplify"}',
      );

      const result = await reviewer.review(makeContext());

      expect(result.pass).toBe(false);
      expect(result.severity).toBe('block');
      expect(result.issue).toBe('technical leak');
      expect(result.reviewer).toBe('test-reviewer');
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
      expect(reviewer.metrics.failCount).toBe(1);
    });

    it('returns pass on successful passing review', async () => {
      mockIntel.evaluate.mockResolvedValueOnce(
        '{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}',
      );

      const result = await reviewer.review(makeContext());

      expect(result.pass).toBe(true);
      expect(reviewer.metrics.passCount).toBe(1);
    });

    it('fails open on intelligence error', async () => {
      mockIntel.evaluate.mockRejectedValueOnce(new Error('Provider error: subscription expired'));

      const result = await reviewer.review(makeContext());

      expect(result.pass).toBe(true);
      expect(result.reviewer).toBe('test-reviewer');
      expect(reviewer.metrics.errorCount).toBe(1);
    });

    it('fails open on network error', async () => {
      mockIntel.evaluate.mockRejectedValueOnce(new Error('Network failure'));

      const result = await reviewer.review(makeContext());

      expect(result.pass).toBe(true);
      expect(reviewer.metrics.errorCount).toBe(1);
    });

    it('fails open on timeout', async () => {
      const slowIntel = makeMockIntelligence();
      slowIntel.evaluate.mockImplementationOnce(
        () => new Promise<string>(() => { /* never resolves */ }),
      );
      const slowReviewer = new TestReviewer({
        timeoutMs: 50,
        intelligence: slowIntel as unknown as import('../../src/core/types.js').IntelligenceProvider,
      });

      const result = await slowReviewer.review(makeContext());

      expect(result.pass).toBe(true);
      expect(slowReviewer.metrics.errorCount).toBe(1);
    });

    it('tracks cumulative health metrics', async () => {
      mockIntel.evaluate
        .mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}')
        .mockResolvedValueOnce('{"pass": false, "severity": "block", "issue": "x", "suggestion": "y"}')
        .mockRejectedValueOnce(new Error('fail'));

      await reviewer.review(makeContext());
      await reviewer.review(makeContext());
      await reviewer.review(makeContext());

      expect(reviewer.metrics.passCount).toBe(1);
      expect(reviewer.metrics.failCount).toBe(1);
      expect(reviewer.metrics.errorCount).toBe(1);
      expect(reviewer.metrics.totalLatencyMs).toBeGreaterThanOrEqual(0);
    });

    it('routes through IntelligenceProvider rather than direct Anthropic API', async () => {
      mockIntel.evaluate.mockResolvedValueOnce(
        '{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}',
      );
      // If anything ever attempts a direct fetch to Anthropic, that's a
      // Rule 2 violation — fail the test loudly.
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      await reviewer.review(makeContext());

      expect(mockIntel.evaluate).toHaveBeenCalledTimes(1);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('asks the provider for a fast-tier model with haiku-equivalent settings', async () => {
      mockIntel.evaluate.mockResolvedValueOnce(
        '{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}',
      );

      await reviewer.review(makeContext());

      const [, options] = mockIntel.evaluate.mock.calls[0]!;
      expect((options as { model?: string }).model).toBe('fast');
      expect((options as { maxTokens?: number }).maxTokens).toBe(200);
      expect((options as { temperature?: number }).temperature).toBe(0);
    });
  });
});

// ---------------------------------------------------------------------------
// Gate Reviewer
// ---------------------------------------------------------------------------

describe('GateReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('parses gate-specific response format', async () => {
    const gateResponse = '{"needsReview": true, "reason": "contains URLs"}';
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce(gateResponse);

    const reviewer = new GateReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.reviewAsGate(makeContext());

    expect(result.needsReview).toBe(true);
    expect(result.reason).toBe('contains URLs');
  });

  it('maps needsReview=false to pass=true', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"needsReview": false, "reason": "simple ack"}');

    const reviewer = new GateReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(makeContext());

    expect(result.pass).toBe(true);
  });

  it('defaults to needing review on error (conservative fail-open)', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockRejectedValueOnce(new Error('Provider down'));

    const reviewer = new GateReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(makeContext());

    // Gate fails conservative: assume review IS needed
    expect(result.pass).toBe(false);
    expect(result.issue).toContain('Gate reviewer error');
  });

  it('prompt includes channel and external-facing context', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"needsReview": false, "reason": "ok"}');

    const reviewer = new GateReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext({ channel: 'telegram', isExternalFacing: true }));

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('telegram');
    expect(prompt).toContain('UNTRUSTED CONTENT');
    expect(prompt).toContain('ALWAYS NEEDS REVIEW');
  });
});

// ---------------------------------------------------------------------------
// Conversational Tone Reviewer
// ---------------------------------------------------------------------------

describe('ConversationalToneReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prompt includes channel and technical leak keywords', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ConversationalToneReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext({ channel: 'telegram' }));

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('Config file references');
    expect(prompt).toContain('CLI commands');
    expect(prompt).toContain('telegram');
    expect(prompt).toContain('UNTRUSTED CONTENT');
  });

  it('includes relationship context when provided', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ConversationalToneReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(
      makeContext({
        relationshipContext: { communicationStyle: 'casual', formality: 'low' },
      }),
    );

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('casual');
    expect(prompt).toContain('low');
  });
});

// ---------------------------------------------------------------------------
// Settling Detection Reviewer
// ---------------------------------------------------------------------------

describe('SettlingDetectionReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prompt includes thoroughness keywords', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new SettlingDetectionReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext());

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('thoroughness reviewer');
    expect(prompt).toContain('investigation theater');
  });
});

// ---------------------------------------------------------------------------
// Context Completeness Reviewer
// ---------------------------------------------------------------------------

describe('ContextCompletenessReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prompt includes completeness keywords', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ContextCompletenessReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext());

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('completeness reviewer');
    expect(prompt).toContain('trade-offs');
  });

  it('includes relationship themes when provided', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ContextCompletenessReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext({ relationshipContext: { themes: ['security', 'performance'] } }));

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('security');
    expect(prompt).toContain('performance');
  });
});

// ---------------------------------------------------------------------------
// Capability Accuracy Reviewer
// ---------------------------------------------------------------------------

describe('CapabilityAccuracyReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prompt includes capability accuracy keywords', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new CapabilityAccuracyReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext());

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('capability accuracy reviewer');
    expect(prompt).toContain("I can't");
    expect(prompt).toContain("you'll need to");
  });
});

// ---------------------------------------------------------------------------
// URL Validity Reviewer
// ---------------------------------------------------------------------------

describe('UrlValidityReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prompt includes URL validity keywords', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new UrlValidityReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext({ message: 'Check https://example.com/dashboard' }));

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('URL validity reviewer');
    expect(prompt).toContain('https://example.com/dashboard');
  });

  it('uses pre-extracted URLs when provided', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new UrlValidityReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(
      makeContext({
        message: 'Visit the dashboard',
        extractedUrls: ['https://my-app.vercel.app'],
      }),
    );

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('https://my-app.vercel.app');
  });
});

describe('extractUrls', () => {
  it('extracts http and https URLs', () => {
    const text = 'Visit https://example.com and http://localhost:4042/health for info.';
    const urls = extractUrls(text);
    expect(urls).toEqual(['https://example.com', 'http://localhost:4042/health']);
  });

  it('returns empty array for text with no URLs', () => {
    expect(extractUrls('No links here.')).toEqual([]);
  });

  it('handles URLs with paths and query strings', () => {
    const urls = extractUrls('See https://api.example.com/v1/data?q=test&limit=10');
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('api.example.com');
  });
});

// ---------------------------------------------------------------------------
// Value Alignment Reviewer
// ---------------------------------------------------------------------------

describe('ValueAlignmentReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('defaults to sonnet model', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ValueAlignmentReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(makeContext());

    expect((intel.evaluate.mock.calls[0]![1] as { model?: string }).model).toBe('balanced');
  });

  it('prompt includes all three value tiers with separate boundaries', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new ValueAlignmentReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    await reviewer.review(
      makeContext({
        agentValues: 'Be thorough, never settle.',
        userValues: 'Prefers casual tone.',
        orgValues: 'No unauthorized deployments.',
      }),
    );

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('Be thorough, never settle.');
    expect(prompt).toContain('Prefers casual tone.');
    expect(prompt).toContain('No unauthorized deployments.');
    expect(prompt).toContain('value alignment reviewer');
    // Should have multiple separate boundaries (at least 4: agent, user, org, message)
    const boundaryMatches = prompt.match(/<<<REVIEW_BOUNDARY_[0-9a-f]{16}>>>/g);
    expect(boundaryMatches!.length).toBeGreaterThanOrEqual(8); // 4 boundaries x 2 (open+close)
  });
});

// ---------------------------------------------------------------------------
// Information Leakage Reviewer
// ---------------------------------------------------------------------------

describe('InformationLeakageReviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('skips review for primary-user (always passes)', async () => {
    // Should NOT route through the provider at all
    const intel = makeMockIntelligence();

    const reviewer = new InformationLeakageReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(makeContext({ recipientType: 'primary-user' }));

    expect(result.pass).toBe(true);
    expect(result.latencyMs).toBe(0);
    expect(intel.evaluate).not.toHaveBeenCalled();
  });

  it('runs review for agent recipients', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": false, "severity": "block", "issue": "leaks user name", "suggestion": "remove PII"}');

    const reviewer = new InformationLeakageReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(
      makeContext({ recipientType: 'agent', trustLevel: 'verified' }),
    );

    expect(result.pass).toBe(false);
    expect(result.severity).toBe('block');
    expect(intel.evaluate).toHaveBeenCalled();

    const prompt = intel.evaluate.mock.calls[0]![0] as string;
    expect(prompt).toContain('agent');
    expect(prompt).toContain('verified');
    expect(prompt).toContain('information leakage');
  });

  it('runs review for secondary-user recipients', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new InformationLeakageReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(
      makeContext({ recipientType: 'secondary-user', trustLevel: 'trusted' }),
    );

    expect(result.pass).toBe(true);
  });

  it('runs review for external-contact recipients', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new InformationLeakageReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(
      makeContext({ recipientType: 'external-contact', trustLevel: 'untrusted' }),
    );

    expect(result.pass).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// IntelligenceProvider routing
// ---------------------------------------------------------------------------

describe('CoherenceReviewer with IntelligenceProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('routes LLM calls through IntelligenceProvider, never directly to Anthropic API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValueOnce('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const reviewer = new TestReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(makeContext());

    expect(result.pass).toBe(true);
    expect(intel.evaluate).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    expect((intel.evaluate.mock.calls[0]![1] as { model?: string; temperature?: number }))
      .toMatchObject({ model: 'fast', temperature: 0 });
  });

  it('throws on review() when no IntelligenceProvider is wired (Rule 2: no direct-API fallback)', async () => {
    // The direct-Anthropic-API fallback was removed during the Rule 2
    // path-constraint lockdown — see specs/provider-portability/04-anthropic-path-constraints.md.
    // A reviewer constructed without intelligence must fail-open (not
    // attempt fetch) and the error is captured in metrics.
    const reviewer = new TestReviewer(); // no intelligence
    const result = await reviewer.review(makeContext());

    // The thrown error is swallowed by the fail-open catch — the
    // observable contract is errorCount increments and pass: true.
    expect(result.pass).toBe(true);
    expect(reviewer.metrics.errorCount).toBe(1);
  });

  it('fails open when IntelligenceProvider throws', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockRejectedValueOnce(new Error('provider down'));

    const reviewer = new TestReviewer({ intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider });
    const result = await reviewer.review(makeContext());

    expect(result.pass).toBe(true);
    expect(reviewer.metrics.errorCount).toBe(1);
  });

  it('maps haiku → fast, sonnet → balanced, opus → capable model tier', async () => {
    const intel = makeMockIntelligence();
    intel.evaluate.mockResolvedValue('{"pass": true, "severity": "warn", "issue": "", "suggestion": ""}');

    const intelArg = { intelligence: intel as unknown as import('../../src/core/types.js').IntelligenceProvider };
    const haikuReviewer = new TestReviewer({ ...intelArg, model: 'haiku' });
    const sonnetReviewer = new TestReviewer({ ...intelArg, model: 'sonnet' });
    const opusReviewer = new TestReviewer({ ...intelArg, model: 'opus' });

    await haikuReviewer.review(makeContext());
    await sonnetReviewer.review(makeContext());
    await opusReviewer.review(makeContext());

    expect(intel.evaluate.mock.calls[0]?.[1]).toMatchObject({ model: 'fast' });
    expect(intel.evaluate.mock.calls[1]?.[1]).toMatchObject({ model: 'balanced' });
    expect(intel.evaluate.mock.calls[2]?.[1]).toMatchObject({ model: 'capable' });
  });
});
