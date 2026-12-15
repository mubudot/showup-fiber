# Direct tUSD deposits on Fiber testnet

15 December 2026, UTC. ShowUp ran two 5 tUSD tickets on one private Alice → hub channel using fnn 0.10.1. This is a test xUDT with six display decimals, no backing and no redemption. The hosted demo simulates tUSD.

## ShowUp engine run

Balances are Alice spendable / hub local in tUSD. Times are observations from the client, not RPC latency. Each invoice and its payer session share the SHA-256 payment hash shown below.

| Observed UTC | Alice / hub | Invoice / payment | Payment hash |
| --- | --- | --- | --- |
| 02:31:25.085 | 45 / 5 | Before registration | — |
| 02:31:25.345 | 40 / 5 | Received / Inflight | `0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d` |
| 02:31:25.573 | 45 / 5 | Cancelled / Failed | `0xab47f5f5c209453e7ea4e67ff1696c0ca4e5ffe1d7cec9ee5b6df6dc64c5506d` |
| 02:31:25.821 | 40 / 5 | Received / Inflight | `0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f` |
| 02:32:00.214 | 40 / 10 | Paid / Success | `0xb57103980b6b7b39930cc032bc62451891cc7c3ea84ce2ffa43b66477358ae9f` |

Both holds showed 5,000,000 units offered by Alice and incoming at the hub with matching pending TLCs. Both finished with zero pending and zero fees. ShowUp issued hash-only Fibt invoices, checked the first ticket by QR value and called `cancel_invoice`. The payer's Failed status means the hold was released. At the scheduled end ShowUp closed the event and called `settle_invoice` with the second preimage. The signed v4 ledger and one settlement receipt verified. There was no camera, router, fund payout or on-chain ledger anchor in this run.

The [fixture](../tests/fixtures/udt.json) contains selected fields from list_channels, get_invoice, parse_invoice and get_payment plus balance samples. Invoice addresses, signatures, node identifiers and preimages are omitted. The [local player](../web/recordings.ts) replays these two tickets. An explorer can confirm funding, not off-chain outcomes.

## Network setup

All new on-chain transactions were on CKB testnet. The issuer was a fresh testnet key held outside the project. Channel capacity came from existing faucet-funded testnet nodes.

- [Faucet claim 709828](https://testnet.explorer.nervos.org/transaction/0xe90f71b28bac9ab917255bed85a320435d288d7dce75c6af7c76b313329a1cc2) funded the issuer with 10,000 test CKB.
- [Issue and mint](https://testnet.explorer.nervos.org/transaction/0x6efe536114d7048cd6bba3f70318df4bb05d26cfc064cdcf16d3f5102631427d) were one transaction in block 23,390,659. Output 0 sent Alice 100,000,000 base units. Fee 667 shannons.
- [Channel funding](https://testnet.explorer.nervos.org/transaction/0xa30b09b5aadc62bf5bca1283fd915549da0cbd91e3309d28e935d1f48a340e92) committed 50,000,000 units in output 0 of block 23,390,675. Both sides reported ChannelReady. We left the channel open. No close transaction.

We used the [CKB token guide](https://docs.nervos.org/docs/dapp/create-token) and the [Fiber transfer guide](https://www.fiber.world/docs/quick-start/transfer-stablecoin). The standard [testnet xUDT dependency](https://testnet.explorer.nervos.org/transaction/0xbf6fb538763efec2a70a6a3dcb7242787087e1030c4e7d86585bc63a9d337f5f) already existed. The script args are the issuer lock hash followed by four zero flag bytes. The name and precision are application conventions.

We backed up the startup template and the three configs, added this entry under `udt_whitelist` alongside RUSD, restarted the nodes and checked `node_info` and the existing CKB channels. The anchors in the args pattern belong only in the whitelist.

```yaml
- name: tUSD
  script:
    code_hash: 0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb
    hash_type: type
    args: ^0x5cd22409f3aaca969eec8ddcc5c6e4f4e21d5d253c878bb6aef677241467eec000000000$
  cell_deps:
    - type_id:
        code_hash: 0x00000000000000000000000000000000000000000000000000545950455f4944
        hash_type: type
        args: 0x44ec8b96663e06cc94c8c468a4d46d7d9af69eaf418f6390c9f11bb763dda0ae
  auto_accept_amount: 50000000
```

## Earlier protocol probe

The first two payments used raw RPCs before the application run. Both had zero fees, 5 tUSD offered and received while held, and no remaining TLC balance afterward.

| Payment hash | Alice spendable / hub local, before → held → after | Final invoice / payer |
| --- | --- | --- |
| `0x1c96830b833ba0988cf3b57571edf8c43a6314fb4653f4107d71a8a7673da923` | 50 / 0 → 45 / 0 → 50 / 0 | Cancelled / Failed |
| `0x5da790a15de20e37d17cdc4c88d78a7c9d6eeac605dc6ef07fdccedc3c431ad8` | 50 / 0 → 45 / 0 → 45 / 5 | Paid / Success |

Two initial checks stopped before payment. The probe raised `AssertionError` because it expected a JSON script in the decoded invoice. fnn takes a JSON `udt_type_script` at issue time and returns a packed Molecule `udt_script` in the attributes. The first engine attempt raised `Unexpected testnet tUSD invoice.` because a fixed amount can appear between the currency and separator. ShowUp checks Fibt, the signature field, hash, SHA-256, amount and exact packed script. The session omits amount and asset, so it is matched by hash to the checked invoice.

## Repeat with your own testnet nodes

1. Use private fnn 0.10.1 testnet RPCs as in [local setup](OPERATIONS.md#run-locally). Only Alice and the hub are needed here. Keep the simulator off.
2. Fund both nodes using testnet faucet CKB and obtain this exact test asset for Alice. A new issuer produces a different script. A ticker alone cannot substitute for it. For an independent issuance, update the pinned script and whitelist together in a private build and use your own fixtures.
3. Connect Alice to the hub and call `open_channel` with its pubkey, `public: false`, `funding_amount: "0x2faf080"` and `funding_udt_type_script` set to the literal [testnet script](../assets.ts). Wait for one idle direct ChannelReady channel on both sides with at least 5 tUSD spendable at Alice.
4. After installing dependencies run `npm run e2e:udt`. It uses a temporary database and real time. Success transfers 5 test tUSD to the hub. It never issues tokens, opens channels or pays the beneficiary. For the local UI select **Deposit asset → tUSD** and **Alice · direct**. Routed tUSD and a real tUSD fund payout remain untested.
