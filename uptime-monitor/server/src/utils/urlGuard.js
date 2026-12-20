const net = require('net');
const dns = require('dns').promises;
const AppError = require('./AppError');

const blocked = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['127.0.0.0', 8], ['169.254.0.0', 16],
 ['172.16.0.0', 12], ['192.168.0.0', 16], ['100.64.0.0', 10]]
  .forEach(([a, p]) => blocked.addSubnet(a, p, 'ipv4'));
blocked.addAddress('::', 'ipv6');
blocked.addAddress('::1', 'ipv6');
blocked.addSubnet('fc00::', 7, 'ipv6');
blocked.addSubnet('fe80::', 10, 'ipv6');

function isBlocked(ip) {
  const lower = ip.toLowerCase();
  if (net.isIPv6(lower)) {
    // ::ffff:127.0.0.1 or its hex form ::ffff:7f00:1
    const dotted = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (dotted) return blocked.check(dotted[1], 'ipv4');
    const hex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex) {
      const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
      return blocked.check(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`, 'ipv4');
    }
    return blocked.check(lower, 'ipv6');
  }
  return blocked.check(lower, 'ipv4');
}

async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new AppError(400, 'Invalid URL', 'INVALID_URL'); }
  if (!['http:', 'https:'].includes(u.protocol))
    throw new AppError(400, 'Only http and https URLs are allowed', 'INVALID_URL_SCHEME');
  if (u.username || u.password)
    throw new AppError(400, 'Credentials in URLs are not allowed', 'INVALID_URL_CREDENTIALS');

  const host = u.hostname.replace(/^\[|\]$/g, ''); // Node keeps brackets on IPv6
  let addrs;
  if (net.isIP(host)) {
    addrs = [host];
  } else {
    try {
      addrs = (await dns.lookup(host, { all: true })).map((a) => a.address);
    } catch {
      throw new AppError(400, 'Hostname could not be resolved', 'INVALID_URL_DNS');
    }
  }
  if (addrs.some(isBlocked))
    throw new AppError(400, 'URL points to a private or loopback address', 'INVALID_URL_HOST');
  return u.href;
}

module.exports = { assertPublicUrl, isBlocked };