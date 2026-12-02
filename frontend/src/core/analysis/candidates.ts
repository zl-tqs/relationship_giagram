import { COMMON_SURNAMES, COMPOUND_SURNAMES } from './lexicon';
import type { CandidateConfidence, OnlineLookupCharacter } from './types';

export interface MergeableCandidate {
  key: string;
  originalName: string;
  name: string;
  count: number;
  confidence: CandidateConfidence;
  selected: boolean;
  aliases?: string[];
}

export interface OnlineCandidateRow {
  key: string;
  name: string;
  aliases: string[];
  description?: string;
  matched: boolean;
  selected: boolean;
}

function isSamePersonName(left: string, right: string) {
  const a = left.trim();
  const b = right.trim();
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length < 2) return false;
  if (longer === `${shorter}儿`) return true;
  if (!longer.endsWith(shorter)) return false;
  const prefix = longer.slice(0, longer.length - shorter.length);
  return (prefix.length === 1 && COMMON_SURNAMES.has(prefix))
    || (prefix.length === 2 && COMPOUND_SURNAMES.includes(prefix));
}

function matchesOnlineName(row: MergeableCandidate, character: OnlineLookupCharacter) {
  const localNames = [row.name, ...(row.aliases ?? [])];
  const onlineNames = [character.name, ...(character.aliases ?? [])];
  return onlineNames.some((online) => localNames.some((local) => isSamePersonName(local, online)));
}

export function buildOnlineCandidateRows<T extends MergeableCandidate>(
  rows: T[],
  characters: OnlineLookupCharacter[],
): OnlineCandidateRow[] {
  return characters
    .map((character, index) => {
      const name = character.name.trim();
      return {
        key: `online-${index}-${name}`,
        name,
        aliases: (character.aliases ?? []).map((alias) => alias.trim()).filter(Boolean),
        description: character.description,
        matched: rows.some((row) => matchesOnlineName(row, character)),
        selected: false,
      };
    })
    .filter((row) => row.name);
}

export function addOnlineAliases<T extends MergeableCandidate>(
  rows: T[],
  characters: OnlineLookupCharacter[],
): T[] {
  return rows.map((row) => {
    const matched = characters.find((character) => matchesOnlineName(row, character));
    if (!matched) return row;
    return {
      ...row,
      aliases: [...new Set([...(row.aliases ?? []), matched.name, ...(matched.aliases ?? [])])]
        .filter((alias) => alias !== row.name),
    };
  });
}

export function mergeCandidateRows<T extends MergeableCandidate>(
  rows: T[],
  sourceKey: string,
  targetKey: string,
): T[] {
  if (sourceKey === targetKey) return rows;
  const source = rows.find((row) => row.key === sourceKey);
  const target = rows.find((row) => row.key === targetKey);
  if (!source || !target) return rows;

  const aliases = new Set([
    ...(target.aliases ?? []),
    ...(source.aliases ?? []),
    source.originalName,
    source.name,
  ].filter(Boolean));
  aliases.delete(target.name);
  aliases.delete(target.originalName);

  return rows
    .filter((row) => row.key !== sourceKey)
    .map((row) => (
      row.key === targetKey
        ? {
            ...row,
            count: row.count + source.count,
            selected: row.selected || source.selected,
            aliases: [...aliases],
          }
        : row
    ));
}
