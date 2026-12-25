import { BUILT_IN_RULES } from './rules';
import {
  CustomTerm,
  RedactionMatch,
  RedactionResult,
  RedactionRule,
  RestoreResult,
  RuleCategory,
  VaultEntry,
  VaultSnapshot,
} from './types';

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizePrefix(prefix?: string): string {
  const cleaned = (prefix || 'CUSTOM')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || 'CUSTOM';
}

function findCaptureGroupOffset(
  fullMatch: string,
  fullIndex: number,
  captured: string
): { start: number; end: number } | null {
  const rel = fullMatch.indexOf(captured);
  if (rel === -1) return null;
  // Prefer the last occurrence when the same substring appears earlier in the key name
  const lastRel = fullMatch.lastIndexOf(captured);
  const chosen = lastRel >= 0 ? lastRel : rel;
  return {
    start: fullIndex + chosen,
    end: fullIndex + chosen + captured.length,
  };
}

export class MaskVaultEngine {
  private ruleEnabled = new Map<string, boolean>();
  private customTerms: CustomTerm[] = [];
  private originalToPlaceholder = new Map<string, string>();
  private placeholderToEntry = new Map<string, VaultEntry>();
  private prefixCounters = new Map<string, number>();

  constructor(options?: {
    ruleOverrides?: Record<string, boolean>;
    customTerms?: CustomTerm[];
  }) {
    for (const rule of BUILT_IN_RULES) {
      this.ruleEnabled.set(rule.id, rule.enabledByDefault);
    }
    if (options?.ruleOverrides) {
      this.applyRuleOverrides(options.ruleOverrides);
    }
    if (options?.customTerms) {
      this.customTerms = options.customTerms.map((t) => ({ ...t }));
    }
  }

  public getRules(): Array<RedactionRule & { enabled: boolean }> {
    return BUILT_IN_RULES.map((rule) => ({
      ...rule,
      enabled: this.ruleEnabled.get(rule.id) ?? rule.enabledByDefault,
    }));
  }

  public getRuleOverrides(): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    for (const rule of BUILT_IN_RULES) {
      out[rule.id] = this.ruleEnabled.get(rule.id) ?? rule.enabledByDefault;
    }
    return out;
  }

  public applyRuleOverrides(overrides: Record<string, boolean>): void {
    for (const rule of BUILT_IN_RULES) {
      if (Object.prototype.hasOwnProperty.call(overrides, rule.id)) {
        this.ruleEnabled.set(rule.id, Boolean(overrides[rule.id]));
      }
    }
  }

  public setRuleEnabled(id: string, enabled: boolean): void {
    if (this.ruleEnabled.has(id)) {
      this.ruleEnabled.set(id, enabled);
    }
  }

  public getCustomTerms(): CustomTerm[] {
    return this.customTerms.map((t) => ({ ...t }));
  }

  public setCustomTerms(terms: CustomTerm[]): void {
    this.customTerms = terms
      .filter((t) => t.term.trim().length > 0)
      .map((t) => ({
        ...t,
        term: t.term.trim(),
        prefix: normalizePrefix(t.prefix),
      }));
  }

  public getExistingPlaceholderRanges(text: string): Array<{ start: number; end: number }> {
    const ranges: Array<{ start: number; end: number }> = [];
    const re = /<[A-Z][A-Z0-9_]*_\d+>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (this.placeholderToEntry.has(m[0])) {
        ranges.push({ start: m.index, end: m.index + m[0].length });
      }
    }
    return ranges;
  }

  public findMatches(text: string): RedactionMatch[] {
    const candidates: RedactionMatch[] = [];

    // 1. Custom watchwords (highest priority so user domain secrets always win)
    for (const term of this.customTerms) {
      if (!term.enabled || !term.term) continue;
      const flags = term.caseSensitive ? 'g' : 'gi';
      const regex = new RegExp(escapeRegExp(term.term), flags);
      const prefix = normalizePrefix(term.prefix);
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        candidates.push({
          start: m.index,
          end: m.index + m[0].length,
          value: m[0],
          category: 'custom',
          prefix,
          priority: 5,
        });
      }
    }

    // 2. Built-in rules ordered by specificity
    for (const rule of BUILT_IN_RULES) {
      if (!(this.ruleEnabled.get(rule.id) ?? rule.enabledByDefault)) continue;
      for (const pattern of rule.patterns) {
        const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
        let m: RegExpExecArray | null;
        while ((m = regex.exec(text)) !== null) {
          if (m[0].length === 0) {
            regex.lastIndex++;
            continue;
          }
          if (pattern.captureGroup !== undefined) {
            const captured = m[pattern.captureGroup];
            if (!captured) continue;
            if (pattern.validate && !pattern.validate(captured)) continue;
            const span = findCaptureGroupOffset(m[0], m.index, captured);
            if (!span) continue;
            candidates.push({
              start: span.start,
              end: span.end,
              value: captured,
              category: rule.id,
              prefix: rule.prefix,
              priority: rule.priority,
            });
          } else {
            const value = m[0];
            if (pattern.validate && !pattern.validate(value)) continue;
            candidates.push({
              start: m.index,
              end: m.index + value.length,
              value,
              category: rule.id,
              prefix: rule.prefix,
              priority: rule.priority,
            });
          }
        }
      }
    }

    // Exclude already-inserted placeholders so redact() is idempotent
    const reserved = this.getExistingPlaceholderRanges(text);

    // Sort by priority asc, then longer span desc, then start asc
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const lenDiff = b.end - b.start - (a.end - a.start);
      if (lenDiff !== 0) return lenDiff;
      return a.start - b.start;
    });

    const accepted: RedactionMatch[] = [];
    const overlaps = (s1: number, e1: number, s2: number, e2: number) =>
      s1 < e2 && s2 < e1;

    for (const c of candidates) {
      if (reserved.some((r) => overlaps(c.start, c.end, r.start, r.end))) {
        continue;
      }
      if (accepted.some((a) => overlaps(c.start, c.end, a.start, a.end))) {
        continue;
      }
      accepted.push(c);
    }

    accepted.sort((a, b) => a.start - b.start);
    return accepted;
  }

  private getOrCreatePlaceholder(
    original: string,
    category: RuleCategory,
    prefix: string
  ): { placeholder: string; isNew: boolean } {
    const existing = this.originalToPlaceholder.get(original);
    if (existing) {
      const entry = this.placeholderToEntry.get(existing);
      if (entry) {
        entry.count += 1;
        return { placeholder: existing, isNew: false };
      }
    }

    const nextNum = (this.prefixCounters.get(prefix) ?? 0) + 1;
    this.prefixCounters.set(prefix, nextNum);
    const placeholder = `<${prefix}_${nextNum}>`;

    const entry: VaultEntry = {
      placeholder,
      original,
      category,
      prefix,
      count: 1,
      createdAt: Date.now(),
    };
    this.originalToPlaceholder.set(original, placeholder);
    this.placeholderToEntry.set(placeholder, entry);
    return { placeholder, isNew: true };
  }

  public redact(text: string): RedactionResult {
    const matches = this.findMatches(text);
    if (matches.length === 0) {
      return {
        redactedText: text,
        matchesFound: 0,
        newEntries: 0,
        reusedEntries: 0,
        countsByCategory: {},
      };
    }

    let out = '';
    let cursor = 0;
    let newEntries = 0;
    let reusedEntries = 0;
    const countsByCategory: Partial<Record<RuleCategory, number>> = {};

    for (const match of matches) {
      out += text.slice(cursor, match.start);
      const { placeholder, isNew } = this.getOrCreatePlaceholder(
        match.value,
        match.category,
        match.prefix
      );
      out += placeholder;
      cursor = match.end;
      if (isNew) {
        newEntries += 1;
      } else {
        reusedEntries += 1;
      }
      countsByCategory[match.category] = (countsByCategory[match.category] ?? 0) + 1;
    }
    out += text.slice(cursor);

    return {
      redactedText: out,
      matchesFound: matches.length,
      newEntries,
      reusedEntries,
      countsByCategory,
    };
  }

  public restore(text: string): RestoreResult {
    let replacedCount = 0;
    const unresolvedSet = new Set<string>();

    const restoredText = text.replace(/<[A-Z][A-Z0-9_]*_\d+>/g, (token) => {
      const entry = this.placeholderToEntry.get(token);
      if (entry) {
        replacedCount += 1;
        return entry.original;
      }
      unresolvedSet.add(token);
      return token;
    });

    return {
      restoredText,
      replacedCount,
      unresolvedPlaceholders: Array.from(unresolvedSet),
    };
  }

  public getSnapshot(): VaultSnapshot {
    const entries = Array.from(this.placeholderToEntry.values()).sort(
      (a, b) => a.createdAt - b.createdAt || a.placeholder.localeCompare(b.placeholder)
    );
    const totalOccurrences = entries.reduce((sum, e) => sum + e.count, 0);
    return {
      entries: entries.map((e) => ({ ...e })),
      totalEntries: entries.length,
      totalOccurrences,
    };
  }

  public removePlaceholder(placeholder: string): boolean {
    const entry = this.placeholderToEntry.get(placeholder);
    if (!entry) return false;
    this.placeholderToEntry.delete(placeholder);
    if (this.originalToPlaceholder.get(entry.original) === placeholder) {
      this.originalToPlaceholder.delete(entry.original);
    }
    return true;
  }

  public clear(): void {
    this.originalToPlaceholder.clear();
    this.placeholderToEntry.clear();
    this.prefixCounters.clear();
  }
}
