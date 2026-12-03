// New in Stage 7. Stops the server from being used to reach private networks.
//
// The attack (called SSRF): the connect form lets a visitor type ANY host.
// If they type "169.254.169.254" or "10.0.0.5" the server would try to connect
// from inside the hosting company's network. So on the public server we
//   1. turn the host name into an IP address,
//   2. refuse it if the address is private, loopback, link-local, etc.,
//   3. connect to that exact IP (so the name cannot be changed to something
//      else between the check and the connection).
import net from "node:net";
import dns from "node:dns/promises";
import { HttpError } from "./errors.js";

// BlockList is Node's built-in "is this IP inside any of these ranges?" helper.
const blocked = new net.BlockList();

// IPv4 ranges that are not the public internet.
for (const [network, prefix] of [
  ["0.0.0.0", 8],       // "this network"
  ["10.0.0.0", 8],      // private
  ["100.64.0.0", 10],   // carrier-grade NAT (shared address space)
  ["127.0.0.0", 8],     // loopback (localhost)
  ["169.254.0.0", 16],  // link-local, includes cloud metadata 169.254.169.254
  ["172.16.0.0", 12],   // private
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],  // private
  ["198.18.0.0", 15],   // benchmarking
  ["224.0.0.0", 4],     // multicast
  ["240.0.0.0", 4],     // reserved
]) {
  blocked.addSubnet(network, prefix, "ipv4");
}

// IPv6 ranges.
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");   // loopback
blocked.addSubnet("fc00::", 7, "ipv6");  // unique local (private)
blocked.addSubnet("fe80::", 10, "ipv6"); // link-local
blocked.addSubnet("ff00::", 8, "ipv6");  // multicast

export function isPrivateAddress(ip) {
  const family = net.isIP(ip);

  if (family === 4) {
    return blocked.check(ip, "ipv4");
  }

  if (family === 6) {
    // "::ffff:10.0.0.5" is an IPv4 address written in IPv6 form. Check the IPv4 part.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);

    if (mapped) {
      return blocked.check(mapped[1], "ipv4");
    }

    return blocked.check(ip, "ipv6");
  }

  return true; // not an IP at all: treat as unsafe
}

// Returns the IP address that is safe to connect to.
// Throws HttpError 400 when the host is private or cannot be resolved.
export async function resolvePublicHost(host) {
  const refuse = () =>
    new HttpError(
      400,
      "Connecting to private or internal addresses is not allowed on this server."
    );

  // The host may already be an IP address: no DNS lookup needed.
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) {
      throw refuse();
    }

    return host;
  }

  let addresses;

  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new HttpError(
      400,
      "Unable to connect to database. Check your connection details."
    );
  }

  // If ANY answer is private, refuse (an attacker could publish a mix).
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw refuse();
  }

  return addresses[0].address;
}
