import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { networkInterfaces } from "node:os";
const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const page = path === "/";
  const type = /^\/qa\/(Social|Pad|Phone)-(ja|en)-poster\.png$/.test(path)
    ? "image/png"
    : page
      ? "text/html; charset=utf-8"
      : /^\/store\/(iphone|ipad)-(ja|en)\/0[1-7]-[a-z]+\.png$/.test(path)
        ? "image/png"
        : /^\/video\/(Social|Pad|Phone)-(ja|en)\.mp4$/.test(path)
          ? "video/mp4"
          : path === "/Lightlist.zip"
            ? "application/zip"
            : null;
  if (!type || !["GET", "HEAD"].includes(req.method))
    return res.writeHead(404).end();
  const file = page ? "screenshots/gallery.html" : "output" + path;
  const size = statSync(file, { throwIfNoEntry: false })?.size;
  if (!size) return res.writeHead(404).end();
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = range ? Number(range[1]) : 0,
    end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (start > end) return res.writeHead(416).end();
  if (range) res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200, {
    "content-type": type,
    "content-length": end - start + 1,
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  });
  if (req.method === "HEAD") res.end();
  else createReadStream(file, { start, end }).pipe(res);
});
const host =
  networkInterfaces().en0?.find((x) => x.family === "IPv4")?.address ??
  "127.0.0.1";
server.listen(3018, host, () => console.log("http://" + host + ":3018"));
