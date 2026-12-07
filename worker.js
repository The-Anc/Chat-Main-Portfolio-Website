
export default {
  async fetch(request, env) {
    const range = request.headers.get("Range");

    // Normal requests continue to use Cloudflare's asset server.
    if (!range || request.method !== "GET") {
      return env.ASSETS.fetch(request);
    }

    // Fetch the complete video without the Range header.
    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    headers.delete("Range");
    headers.delete("If-Range");

    const fullRequest = new Request(url, {
      method: "GET",
      headers
    });

    const response = await env.ASSETS.fetch(fullRequest);

    if (!response.ok) return response;

    const data = await response.arrayBuffer();
    const size = data.byteLength;

    // Support standard single-byte video ranges.
    const match = range.match(/^bytes=(\d*)-(\d*)$/);

    if (!match || size === 0) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` }
      });
    }

    let start;
    let end;

    if (match[1] === "") {
      const suffixLength = Number(match[2]);
      start = Math.max(size - suffixLength, 0);
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === ""
        ? size - 1
        : Math.min(Number(match[2]), size - 1);
    }

    if (start >= size || start > end) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` }
      });
    }

    const chunk = data.slice(start, end + 1);
    const resultHeaders = new Headers(response.headers);

    resultHeaders.set("Accept-Ranges", "bytes");
    resultHeaders.set("Content-Range", `bytes ${start}-${end}/${size}`);
    resultHeaders.set("Content-Length", String(chunk.byteLength));
    resultHeaders.delete("Content-Encoding");

    return new Response(chunk, {
      status: 206,
      headers: resultHeaders
    });
  }
};
