// Public explorer references and the signed mock fixture are bundled.
// The server never asks an explorer to verify a guest's ledger.
import { useI18n } from "./i18n.ts";

export const direct = {
  block: 23384279,
  tx: "0x0e13946373fb82ecf1537cba8bfad030b7a90cda95513059e535238d314a9cc3",
};
export const mock = {
  block: 23384827,
  commitment:
    "0xfb36bac6a10ed6fb5b2f47bab5c5b6d2c6499906e9d458eac41347b579a06465",
  tx: "0xd74611e20e9e27fc25fc09c48b85bc48f7c41851532006569e852f4c31dc1fb8",
};
export function AnchorRow({ live = false }: { live?: boolean }) {
  const { t } = useI18n();
  const { tx, block } = live ? direct : mock;
  return (
    <small className="archive-anchor">
      {t(live ? "anchor.directRun" : "anchor.publicMock")} ·{" "}
      {t("anchor.anchored", { block: block.toLocaleString("en-US") })} ·{" "}
      <a
        href={"https://pudge.explorer.nervos.org/transaction/" + tx}
        target="_blank"
        rel="noreferrer"
      >
        tx {tx.slice(0, 12)}… ↗
      </a>
      {!live && (
        <>
          {" "}
          · <a href="#verify">{t("nav.verifyLedger")}</a>.{" "}
          {t("anchor.unanchored")}
        </>
      )}
    </small>
  );
}
