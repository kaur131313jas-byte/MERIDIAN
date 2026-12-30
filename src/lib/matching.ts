import type { MatchRecommendation, UserProfile } from '../shared/types';

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'build', 'want',
    'like', 'more', 'next', 'over', 'years', 'year', 'about', 'have', 'will',
    'their', 'make', 'your', 'people', 'world', 'global', 'startup', 'company',
    'teams', 'team', 'work', 'looking', 'seeking',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w))
  );
}

const COMPLEMENT_PAIRS: Array<[string[], string[]]> = [
  [
    ['engineering', 'software', 'rust', 'python', 'typescript', 'firmware', 'systems', 'backend', 'frontend', 'robotics', 'embedded', 'cloud', 'cad', 'microfluidics'],
    ['business', 'strategy', 'sales', 'go-to-market', 'fundraising', 'pricing', 'compliance', 'commercial', 'marketing', 'finance', 'operations', 'product'],
  ],
  [
    ['research', 'biomedical', 'clinical', 'data', 'ai'],
    ['product', 'design', 'storytelling', 'commercial', 'regulatory', 'community', 'growth'],
  ],
  [
    ['design', 'ux', 'brand', 'storytelling'],
    ['architecture', 'engineering', 'backend', 'systems', 'development', 'embedded'],
  ],
];

function lowerList(arr: string[]): string[] {
  return arr.map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function findComplementary(mySkills: string[], theirSkills: string[]): string[] {
  const mine = lowerList(mySkills);
  const theirs = lowerList(theirSkills);
  const matched: string[] = [];

  for (const [groupA, groupB] of COMPLEMENT_PAIRS) {
    const iHaveA = mine.some((s) => groupA.some((k) => s.includes(k)));
    const theyHaveB = theirs.filter((s) => groupB.some((k) => s.includes(k)));
    if (iHaveA && theyHaveB.length > 0) {
      matched.push(...theyHaveB.slice(0, 2));
    }
    const iHaveB = mine.some((s) => groupB.some((k) => s.includes(k)));
    const theyHaveA = theirs.filter((s) => groupA.some((k) => s.includes(k)));
    if (iHaveB && theyHaveA.length > 0) {
      matched.push(...theyHaveA.slice(0, 2));
    }
  }

  const mineSet = new Set(mine);
  for (const s of theirSkills) {
    if (matched.length >= 3) break;
    if (!mineSet.has(s.toLowerCase()) && !matched.some((m) => m.toLowerCase() === s.toLowerCase())) {
      matched.push(s);
    }
  }

  return Array.from(
    new Set(
      matched.map((item) => {
        const original = theirSkills.find((s) => s.toLowerCase() === item.toLowerCase());
        return original || item;
      })
    )
  ).slice(0, 3);
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface VisionInput {
  goals?: string;
  skills?: string[];
  interests?: string[];
  startupIdea?: string;
  collaborationNeed?: string;
}

export function computeSmartMatches(
  currentUser: UserProfile | null,
  candidates: UserProfile[],
  visionOverride?: VisionInput
): MatchRecommendation[] {
  const mySkills =
    visionOverride?.skills && visionOverride.skills.length > 0
      ? visionOverride.skills
      : currentUser?.skills?.length
      ? currentUser.skills
      : ['Business Strategy', 'Product Management', 'Go-to-Market'];

  const myInterests =
    visionOverride?.interests && visionOverride.interests.length > 0
      ? visionOverride.interests
      : currentUser?.interests || [];

  const collabNeedText = visionOverride?.collaborationNeed || currentUser?.lookingFor?.join(' ') || '';
  const myLookingFor = new Set(
    lowerList(collabNeedText ? collabNeedText.split(/[,/]+/) : currentUser?.lookingFor || [])
  );

  const ambitionCorpus = [
    visionOverride?.goals || currentUser?.ambitions || 'technology startups hardware climate developer tools',
    visionOverride?.startupIdea || currentUser?.currentProject || '',
    currentUser?.vision || '',
    myInterests.join(' '),
    currentUser?.industry || '',
  ].join(' ');

  const myTokens = tokenize(ambitionCorpus);
  const myRegion = (currentUser?.region || '').toLowerCase();

  const scored = candidates
    .filter((c) => c.uid !== currentUser?.uid)
    .map((candidate) => {
      const theirTokens = tokenize(
        `${candidate.ambitions} ${candidate.vision} ${candidate.currentProject} ${candidate.interests.join(' ')} ${candidate.industry}`
      );
      const sharedWords = Array.from(myTokens).filter((w) => theirTokens.has(w));
      const sharedInterests = myInterests.filter((i) =>
        candidate.interests.some((ti) => ti.toLowerCase().includes(i.toLowerCase()) || i.toLowerCase().includes(ti.toLowerCase()))
      );
      const complementary = findComplementary(mySkills, candidate.skills);
      const sameIndustry =
        Boolean(currentUser?.industry) &&
        candidate.industry.toLowerCase() === currentUser?.industry.toLowerCase();
      const sameRegion = Boolean(myRegion) && candidate.region.toLowerCase() === myRegion;
      const roleOverlap = candidate.lookingFor.some((r) =>
        Array.from(myLookingFor).some((need) => need && (r.toLowerCase().includes(need) || need.includes(r.toLowerCase().split(' ')[0])))
      );

      const visionRaw = Math.min(1, (sharedInterests.length * 0.25 + sharedWords.length * 0.14 + (sameIndustry ? 0.35 : 0)));
      const skillRaw = Math.min(1, complementary.length * 0.3 + (candidate.skills.length > 0 ? 0.1 : 0));
      const collabRaw = Math.min(1, (roleOverlap ? 0.5 : 0.2) + (sameRegion ? 0.25 : 0.15) + (candidate.verified ? 0.15 : 0));

      const visionAlignment = Math.round(Math.min(5, Math.max(1, visionRaw * 5)));
      const skillComplement = Math.round(Math.min(5, Math.max(1, skillRaw * 5)));
      const collabReadiness = Math.round(Math.min(5, Math.max(1, collabRaw * 5)));

      const weight =
        sharedInterests.length * 3 +
        sharedWords.length * 2 +
        complementary.length * 3 +
        (sameIndustry ? 4 : 0) +
        (sameRegion ? 2 : 0) +
        (roleOverlap ? 3 : 0);

      let reason = '';
      if (sharedInterests.length > 0 && complementary.length > 0) {
        reason = `You share a focus on ${sharedInterests[0]}. ${candidate.name.split(' ')[0]} brings ${complementary.slice(0, 2).join(' and ')}, complementing your ${mySkills[0] || 'background'}.`;
      } else if (sameIndustry && complementary.length > 0) {
        reason = `Both focused on ${candidate.industry}. Your ${mySkills[0] || 'experience'} pairs directly with their ${complementary.slice(0, 2).join(' and ')} specialization.`;
      } else if (complementary.length > 0) {
        reason = `You bring ${mySkills[0] || 'strategic focus'}, while ${candidate.name.split(' ')[0]} specializes in ${complementary.slice(0, 2).join(' and ')} — a strong pairing for ${candidate.industry || 'new ventures'}.`;
      } else if (sameRegion) {
        reason = `Both building inside ${candidate.region} with aligned venture ambitions.`;
      } else {
        reason = `Aligned around high-conviction building in ${candidate.industry || 'emerging industries'} and open to ${candidate.lookingFor[0]?.toLowerCase() || 'meaningful collaboration'}.`;
      }

      const compatibilityBand: MatchRecommendation['compatibilityBand'] =
        complementary.length >= 2 && (sameIndustry || sharedInterests.length > 0 || sharedWords.length > 0)
          ? 'Strong Complement'
          : sameRegion
          ? 'Regional Ally'
          : 'Shared Vision';

      return {
        weight,
        rec: {
          profile: candidate,
          reason,
          sharedAmbitions: Array.from(new Set([...sharedInterests, ...(sameIndustry ? [candidate.industry] : []), ...sharedWords.slice(0, 2)])).slice(0, 3),
          complementarySkills: complementary,
          compatibilityBand,
          dimensions: {
            visionAlignment,
            skillComplement,
            collabReadiness,
          },
        },
      };
    });

  return scored.sort((a, b) => b.weight - a.weight).map((s) => s.rec);
}
