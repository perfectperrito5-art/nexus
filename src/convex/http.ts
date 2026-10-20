import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { auth } from "./auth";

const http = httpRouter();

auth.addHttpRoutes(http);

// Serve an original PowerPoint only through a short-lived, one-use grant.
// The permission is checked again at request time, so an admin can revoke access.
http.route({
  path: "/presentation-download",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const token = new URL(request.url).searchParams.get("token");
    if (!token || token.length > 100) {
      return new Response("Missing or invalid download token", { status: 400 });
    }
    const grant = await ctx.runMutation(internal.presentationIssues.consumeDownloadGrant, { token });
    if (!grant) {
      return new Response("This original presentation download is no longer available", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }

    try {
      const source = await fetch(grant.url);
      if (!source.ok) {
        return new Response("The original presentation could not be retrieved", { status: 502 });
      }
      const bytes = await source.arrayBuffer();
      if (bytes.byteLength === 0 || bytes.byteLength > 30 * 1024 * 1024) {
        return new Response("Original presentation exceeds the download limit", {
          status: 413,
          headers: { "Cache-Control": "no-store" },
        });
      }
      const safeName = grant.fileName.replace(/[\r\n"]/g, "_").slice(0, 180) || "presentation.pptx";
      const encodedName = encodeURIComponent(safeName);
      const fallbackName = grant.fileType === "application/vnd.ms-powerpoint" ? "presentation.ppt" : "presentation.pptx";
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": grant.fileType,
          "Content-Disposition": `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`,
          "Cache-Control": "no-store, private",
          "Content-Length": String(bytes.byteLength),
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return new Response("Download failed. Please request access again.", { status: 502 });
    }
  }),
});

export default http;
