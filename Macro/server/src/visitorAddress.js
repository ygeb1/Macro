import net from "net";

// True on Azure
export const isDeployed = Boolean(process.env.WEBSITE_SITE_NAME);

// Azure adds the visitor's address to the end of this header
function getAddress(req) {
  const forwarded = isDeployed && req.headers["x-forwarded-for"]?.split(",").at(-1).trim();
  const address = forwarded || req.socket.remoteAddress || "";
  return address
    .replace(/^\[(.+)\](:\d+)?$/, "$1") // [IPv6]:port
    .replace(/^(\d+(?:\.\d+){3}):\d+$/, "$1") // IPv4:port
    .replace(/^::ffff:(?=\d+\.)/i, "");
}

// The first groups of an IPv6 address
function startOfIPv6(address, groups) {
  const [start, end] = address.split("::");
  const left = start ? start.split(":") : [];
  const right = end ? end.split(":") : [];
  const zeros = Array(Math.max(8 - left.length - right.length, 0)).fill("0");
  return [...left, ...(end === undefined ? [] : zeros), ...right].slice(0, groups).join(":");
}

// One visitor to count
// An IPv6 connection has a whole range of addresses
export function getVisitor(req) {
  const address = getAddress(req);
  return net.isIPv6(address) ? startOfIPv6(address, 4) : address;
}

// The address without the part that points to one person
export function getNetwork(req) {
  const address = getAddress(req);
  if (net.isIPv6(address)) return `${startOfIPv6(address, 3)}::`;
  return address.replace(/\.\d+$/, ".x");
}

// Addresses inside Azure don't tell visitors apart
const INTERNAL = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0:0:0:0|f[cd]|fe80)/i;
export const isInternal = visitor => !visitor || INTERNAL.test(visitor);
