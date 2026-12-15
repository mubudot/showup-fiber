"""Render a restricted runtime config from an existing migrated testnet node."""
import os
from pathlib import Path
import sys
import yaml

ROLES = ("seller", "alice", "bob")


def render(text, role):
    index = ROLES.index(role) + 1
    loop = ".".join(map(str, (127, 0, 0, 1)))
    p2p = ".".join(["0"] * 4) if role == "seller" else loop
    rpc = f"{loop}:{index}8227"
    listener = f"/ip4/{p2p}/tcp/{index}8228"
    # Edit the YAML node tree to preserve script hex literals and their types.
    root = yaml.compose(text, Loader=yaml.SafeLoader)

    def fields(node):
        if not isinstance(node, yaml.MappingNode):
            raise ValueError("Expected a mapping")
        result = {k.value: v for k, v in node.value}
        if len(result) != len(node.value) or "<<" in result:
            raise ValueError("Ambiguous config")
        return result

    def drop(node, names):
        node.value = [(k, v) for k, v in node.value if k.value not in names]

    def put(node, name, value):
        drop(node, [name])
        node.value.extend(yaml.compose(yaml.safe_dump({name: value})).value)

    sections = fields(root)
    fiber, api, ckb = (sections[name] for name in ("fiber", "rpc", "ckb"))
    if fields(fiber)["chain"].value != "testnet":
        raise ValueError("Only migrated testnet configurations are accepted")
    if not fields(ckb)["rpc_url"].value.startswith("https://testnet."):
        raise ValueError("Expected the testnet CKB endpoint")
    fields(api)
    drop(fiber, ["listening_addrs", "announced_addrs"])
    put(fiber, "listening_addr", listener)
    put(fiber, "announce_listening_addr", False)
    put(fiber, "auto_accept_channel_ckb_funding_amount", 0)
    put(fiber, "open_channel_auto_accept_min_ckb_funding_amount", 10**18)
    put(api, "listening_addr", rpc)
    put(api, "cors_enabled", False)
    for entry in fields(ckb)["udt_whitelist"].value:
        fields(entry)
        drop(entry, ["auto_accept_amount"])
    return yaml.serialize(root), rpc, listener


def main():
    role = sys.argv[1]
    if role not in ROLES:
        raise SystemExit("Unknown role")
    os.umask(0o077)
    base = Path(os.environ["STATE_DIRECTORY"])
    runtime = Path(os.environ["RUNTIME_DIRECTORY"])
    if ((base / "MOVED_TO_VPS.txt").exists()
            or not (base / "ckb/key").is_file()
            or not (base / "fiber/sk").is_file()
            or not (base / "fiber/store").is_dir()
            or not any((base / "fiber/store").iterdir())):
        raise SystemExit("Expected migrated node state")
    config, rpc, listener = render((base / "config.yml").read_text(), role)
    output = runtime / "node.yml"
    output.write_text(config)
    secret = (base / "password").read_text().rstrip("\n")
    if not secret:
        raise SystemExit("Missing local credentials")
    binary = "/opt/showup/bin/fnn"
    os.execve(binary, [binary, "-c", str(output), "-d", str(base),
                       "--rpc-listening-addr", rpc, "--fiber-listening-addr", listener],
              {"FIBER_SECRET_KEY_PASSWORD": secret, "RUST_LOG": "warn",
               "HOME": str(base), "PATH": os.defpath, "TOKIO_WORKER_THREADS": "1"})


if __name__ == "__main__":
    main()
