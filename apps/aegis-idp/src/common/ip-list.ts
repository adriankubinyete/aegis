import { BlockList, isIP } from "node:net";

/** `203.0.113.7, 10.8.0.0/24, 2001:db8::/32` -> is this address in it? Throws on anything that is not an address or range. */
export function ipList(text: string): (ip: string) => boolean {
  const list = new BlockList();
  const items = text.split(",").map((s) => s.trim());
  for (const item of items.filter(Boolean)) {
    const [address = "", bits, ...rest] = item.split("/");
    const v = isIP(address);
    const size = v === 4 ? 32 : 128;
    const prefix = bits === undefined ? size : /^\d{1,3}$/.test(bits) ? Number(bits) : -1;
    if (!v || rest.length || prefix < 0 || prefix > size) throw new Error(`not an IP address or range: ${item}`);
    list.addSubnet(address, prefix, v === 4 ? "ipv4" : "ipv6");
  }
  return (ip) => {
    const plain = ip.replace(/^::ffff:(?=\d+\.)/i, ""); // an IPv4 seen through an IPv6 socket
    const v = isIP(plain);
    return v !== 0 && list.check(plain, v === 4 ? "ipv4" : "ipv6");
  };
}
