// @ts-ignore: OpenNext genera este archivo durante cf:build.
import handler from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,

  async scheduled(_event: any, env: any, ctx: any) {
    const secret = env.DELIVERY_CRON_SECRET;
    if (!secret) throw new Error("Falta DELIVERY_CRON_SECRET");

    const request = new Request("https://teachypeasy.internal/api/internal/delivery/process", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    });

    ctx.waitUntil(
      handler.fetch(request, env, ctx).then(async (response: Response) => {
        if (!response.ok) {
          throw new Error(`Procesador de entregas respondió ${response.status}`);
        }
        console.log("Procesador de entregas:", await response.text());
      }),
    );
  },
};
