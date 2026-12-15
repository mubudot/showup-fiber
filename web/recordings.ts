// Public observations only. Each run has its own starting balances and clock.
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
  detail: string;
  wallet: string;
  before: number;
  after: number;
  hash: string;
};

export const recordings: {
  name: string;
  date?: string;
  asset?: "tUSD";
  source: string;
  context: string;
  steps: Step[];
}[] = [
  {
    name: "Direct payout",
    source: "docs/STORY.md",
    context:
      "Browser · Simulated camera · Both guests used Alice’s direct wallet.",
    steps: [
      {
        title: "First seat locked",
        observed: "10:15:41.732 UTC",
        detail:
          "The hub received the first hold. One test CKB left Alice’s spendable balance. The hub’s local balance stayed at 51 CKB.",
        wallet: "Alice",
        before: 499,
        after: 498,
        hash: door,
      },
      {
        title: "Check-in released the hold",
        observed: "10:15:46.559 UTC",
        detail:
          "The hub cancelled the invoice. The payer reported Failed and the full deposit came back. Fee paid 0 CKB.",
        wallet: "Alice",
        before: 498,
        after: 499,
        hash: door,
      },
      {
        title: "Second seat locked",
        observed: "10:15:54.582 UTC",
        detail:
          "The second guest locked a fresh invoice for 1 CKB from the same wallet. This ticket never reached the door.",
        wallet: "Alice",
        before: 499,
        after: 498,
        hash: missed,
      },
      {
        title: "No-show settled",
        observed: "10:18:00.755 UTC",
        detail:
          "At close the hub reported Paid and Alice reported Success. Alice had 498 CKB left to spend. The workshop fund was still owed 1 CKB.",
        wallet: "Hub",
        before: 51,
        after: 52,
        hash: missed,
      },
      {
        title: "Manual payout recorded",
        observed: "10:18:02.526 UTC",
        detail:
          "An operator paid Alice as the stand-in fund outside ShowUp. The hub returned to 51 CKB. The dashboard accepted the receipt at zero fee.",
        wallet: "Alice",
        before: 498,
        after: 499,
        hash: payout,
      },
    ],
  },
  {
    name: "Direct tUSD",
    source: "docs/UDT_E2E.md",
    date: "15 Dec 2026",
    asset: "tUSD",
    context:
      "ShowUp engine · Direct testnet xUDT channel · Both tickets used Alice’s wallet.",
    steps: [
      {
        title: "Door deposit held",
        observed: "02:31:25.345 UTC",
        detail:
          "The hub saw Received. Alice had 5 tUSD pending on the direct channel.",
        wallet: "Alice",
        before: 45,
        after: 40,
        hash: "0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d",
      },
      {
        title: "Check-in cancelled the invoice",
        observed: "02:31:25.573 UTC",
        detail:
          "Alice’s payment ended Failed. All 5 tUSD became spendable again.",
        wallet: "Alice",
        before: 40,
        after: 45,
        hash: "0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d",
      },
      {
        title: "Second deposit held",
        observed: "02:31:25.821 UTC",
        detail:
          "A new invoice held 5 tUSD. The hub’s local balance was still 5 tUSD.",
        wallet: "Alice",
        before: 45,
        after: 40,
        hash: "0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f",
      },
      {
        title: "No-show paid at close",
        observed: "02:32:00.214 UTC",
        detail:
          "The hub saw Paid and Alice saw Success. The direct payment cost zero routing fees.",
        wallet: "Hub",
        before: 5,
        after: 10,
        hash: "0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f",
      },
    ],
  },
  {
    name: "Via Bottle",
    source: "E2E.md",
    context:
      "HTTP · 05:06 UTC · Grouped by ticket. Times are observation bounds.",
    steps: [
      {
        title: "Alice locked directly",
        observed: "642 ms to lock",
        detail:
          "The hub received a direct hold. Alice’s starting balance already excluded 1 CKB in a separate timeout test.",
        wallet: "Alice",
        before: 498,
        after: 497,
        hash: direct,
      },
      {
        title: "Door refund",
        observed: "121 ms to balance",
        detail:
          "A QR token check-in cancelled Alice’s invoice. The payer reported Failed and her balance recovered in full.",
        wallet: "Alice",
        before: 497,
        after: 498,
        hash: direct,
      },
      {
        title: "Bob locked via Bottle",
        observed: "1777 ms to lock",
        detail:
          "Bob’s route through Bottle reserved the 1 CKB deposit plus a 0.001 CKB routing fee.",
        wallet: "Bob",
        before: 497.998,
        after: 496.997,
        hash: routed,
      },
      {
        title: "Bob forfeited at close",
        observed: "1043 ms to balance",
        detail:
          "No spendable change · Hub +1 CKB. Bob’s payment succeeded. The 0.001 CKB fee was held at lock.",
        wallet: "Bob",
        before: 496.997,
        after: 496.997,
        hash: routed,
      },
    ],
  },
  {
    name: "Missed minimum",
    source: "docs/QUORUM_E2E.md",
    context:
      "CLI · Two seats locked against a minimum of three. Both holds cancelled.",
    steps: [
      {
        title: "Direct seat locked",
        observed: "09:26:16 UTC",
        detail:
          "Alice’s direct hold was in flight. Both ends of the channel showed the same payment hash.",
        wallet: "Alice",
        before: 499,
        after: 498,
        hash: minimumDirect,
      },
      {
        title: "Routed seat locked",
        observed: "09:26:16 UTC",
        detail:
          "Bob’s hold through Bottle was also in flight. Only two guests had committed when the event started.",
        wallet: "Bob",
        before: 496.997,
        after: 495.996,
        hash: minimumRouted,
      },
      {
        title: "Alice’s balance restored",
        observed: "09:26:46.571 UTC",
        detail:
          "The engine closed the event below minimum and cancelled both invoices. Alice recovered her deposit first.",
        wallet: "Alice",
        before: 498,
        after: 499,
        hash: minimumDirect,
      },
      {
        title: "Bob’s balance restored",
        observed: "09:26:53.493 UTC",
        detail:
          "Bob’s payment stayed in flight briefly after cancellation. His deposit and reserved routing fee both came back. Neither guest paid a fee.",
        wallet: "Bob",
        before: 495.996,
        after: 496.997,
        hash: minimumRouted,
      },
    ],
  },
];
