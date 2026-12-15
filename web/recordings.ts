// Public observations only. Each run has its own starting balances and clock.
import { en, t, type DictKey, type Lang } from "./i18n.ts";

const door =
  "0xae8d0d8e0d695c9e06b886ebb85003b077defd0ea4f8859194241ebc1ab596db";
const missed =
  "0xdf1f86ab24202d3a26899e752f71fbe532a84df92892fe20884e3488a48ef97d";
const payout =
  "0x75f3a92e806ac6d5ee3e6b468e3bd872a1ad3d0b064dcc7f9a87a7bbd1912ea0";
const direct =
  "0xb5b2e54b3ac6f07b4c16115fd1697a8edd0285d9cd8e3e8b0fc87235eaaa0a89";
const routed =
  "0x713460f80bedfd25e9ce4f17bac3b335492117c5b9a2950d61dde0965cb2d739";
const minimumDirect =
  "0x6719f5ff193074c88d313cb68ab27e5ed83d4c9ee3aabf091656b653ce79ba80";
const minimumRouted =
  "0x8924599e836772d99252355c085eaa09ab3b3713232b96e5ef82e6334c37be6f";

type Step = {
  title: string;
  observed: string;
  observedKey?: DictKey;
  titleKey: DictKey;
  detail: string;
  detailKey: DictKey;
  wallet: string;
  before: number;
  after: number;
  hash: string;
};

export type Recording = {
  id: string;
  name: string;
  nameKey: DictKey;
  date?: string;
  dateKey?: DictKey;
  asset?: "tUSD";
  source: string;
  context: string;
  contextKey: DictKey;
  steps: Step[];
};

const step = (
  titleKey: DictKey,
  observed: string | DictKey,
  detailKey: DictKey,
  wallet: string,
  before: number,
  after: number,
  hash: string,
): Step => {
  const isKey = observed in en;
  return {
    title: en[titleKey],
    titleKey,
    observed: isKey ? en[observed as DictKey] : observed,
    observedKey: isKey ? (observed as DictKey) : undefined,
    detail: en[detailKey],
    detailKey,
    wallet,
    before,
    after,
    hash,
  };
};

export const recordings: Recording[] = [
  {
    id: "direct-payout",
    name: en["replay.run.0.name"],
    nameKey: "replay.run.0.name",
    source: "docs/STORY.md",
    context: en["replay.run.0.context"],
    contextKey: "replay.run.0.context",
    steps: [
      step(
        "replay.run.0.step.0.title",
        "10:15:41.732 UTC",
        "replay.run.0.step.0.detail",
        "Alice",
        499,
        498,
        door,
      ),
      step(
        "replay.run.0.step.1.title",
        "10:15:46.559 UTC",
        "replay.run.0.step.1.detail",
        "Alice",
        498,
        499,
        door,
      ),
      step(
        "replay.run.0.step.2.title",
        "10:15:54.582 UTC",
        "replay.run.0.step.2.detail",
        "Alice",
        499,
        498,
        missed,
      ),
      step(
        "replay.run.0.step.3.title",
        "10:18:00.755 UTC",
        "replay.run.0.step.3.detail",
        "Hub",
        51,
        52,
        missed,
      ),
      step(
        "replay.run.0.step.4.title",
        "10:18:02.526 UTC",
        "replay.run.0.step.4.detail",
        "Alice",
        498,
        499,
        payout,
      ),
    ],
  },
  {
    id: "direct-tusd",
    name: en["replay.run.1.name"],
    nameKey: "replay.run.1.name",
    source: "docs/UDT_E2E.md",
    date: en["replay.dateDec15"],
    dateKey: "replay.dateDec15",
    asset: "tUSD",
    context: en["replay.run.1.context"],
    contextKey: "replay.run.1.context",
    steps: [
      step(
        "replay.run.1.step.0.title",
        "02:31:25.345 UTC",
        "replay.run.1.step.0.detail",
        "Alice",
        45,
        40,
        "0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d",
      ),
      step(
        "replay.run.1.step.1.title",
        "02:31:25.573 UTC",
        "replay.run.1.step.1.detail",
        "Alice",
        40,
        45,
        "0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d",
      ),
      step(
        "replay.run.1.step.2.title",
        "02:31:25.821 UTC",
        "replay.run.1.step.2.detail",
        "Alice",
        45,
        40,
        "0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f",
      ),
      step(
        "replay.run.1.step.3.title",
        "02:32:00.214 UTC",
        "replay.run.1.step.3.detail",
        "Hub",
        5,
        10,
        "0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f",
      ),
    ],
  },
  {
    id: "via-bottle",
    name: en["replay.run.2.name"],
    nameKey: "replay.run.2.name",
    source: "E2E.md",
    context: en["replay.run.2.context"],
    contextKey: "replay.run.2.context",
    steps: [
      step(
        "replay.run.2.step.0.title",
        "replay.run.2.step.0.observed",
        "replay.run.2.step.0.detail",
        "Alice",
        498,
        497,
        direct,
      ),
      step(
        "replay.run.2.step.1.title",
        "replay.run.2.step.1.observed",
        "replay.run.2.step.1.detail",
        "Alice",
        497,
        498,
        direct,
      ),
      step(
        "replay.run.2.step.2.title",
        "replay.run.2.step.2.observed",
        "replay.run.2.step.2.detail",
        "Bob",
        497.998,
        496.997,
        routed,
      ),
      step(
        "replay.run.2.step.3.title",
        "replay.run.2.step.3.observed",
        "replay.run.2.step.3.detail",
        "Bob",
        496.997,
        496.997,
        routed,
      ),
    ],
  },
  {
    id: "missed-minimum",
    name: en["replay.run.3.name"],
    nameKey: "replay.run.3.name",
    source: "docs/QUORUM_E2E.md",
    context: en["replay.run.3.context"],
    contextKey: "replay.run.3.context",
    steps: [
      step(
        "replay.run.3.step.0.title",
        "09:26:16 UTC",
        "replay.run.3.step.0.detail",
        "Alice",
        499,
        498,
        minimumDirect,
      ),
      step(
        "replay.run.3.step.1.title",
        "09:26:16 UTC",
        "replay.run.3.step.1.detail",
        "Bob",
        496.997,
        495.996,
        minimumRouted,
      ),
      step(
        "replay.run.3.step.2.title",
        "09:26:46.571 UTC",
        "replay.run.3.step.2.detail",
        "Alice",
        498,
        499,
        minimumDirect,
      ),
      step(
        "replay.run.3.step.3.title",
        "09:26:53.493 UTC",
        "replay.run.3.step.3.detail",
        "Bob",
        495.996,
        496.997,
        minimumRouted,
      ),
    ],
  },
];

export function recordingDate(run: Recording, lang: Lang): string {
  return t(run.dateKey ?? "replay.dateDec14", undefined, lang);
}
