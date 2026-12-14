// Only these published explorer references enter the offline bundle.
// The server never asks an explorer to verify a guest's ledger.
export const direct = {
  block: 23384279,
  tx: "0x0e13946373fb82ecf1537cba8bfad030b7a90cda95513059e535238d314a9cc3",
};
export const mock = {
  block: 23384827,
  tx: "0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8",
};
export function AnchorRow({ live = false }: { live?: boolean }) {
  const { tx, block } = live ? direct : mock;
  return (
    <small className="archive-anchor">
      {live
        ? "Direct run · private snapshot"
        : "Separate public mock · docs/story/anchored.json"}{" "}
      · Sequence 2 anchored on CKB testnet · block{" "}
      {block.toLocaleString("en-US")} ·{" "}
      <a
        href={"https://pudge.explorer.nervos.org/transaction/" + tx}
        target="_blank"
        rel="noreferrer"
      >
        tx {tx.slice(0, 12)}… ↗
      </a>
      {!live &&
        " · Run npm run verify:anchor in the repository. This session is unanchored."}
    </small>
  );
}
