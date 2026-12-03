import { buildContentSecurityPolicy } from "./csp";

const PADDLE_CDN = "https://cdn.paddle.com https://sandbox-cdn.paddle.com";
const PADDLE_FRAME = "https://buy.paddle.com https://sandbox-buy.paddle.com";

describe("buildContentSecurityPolicy", () => {
  it("includes the Convex host in img-src and connect-src (https + wss), and Paddle's CDN and checkout frame", () => {
    const csp = buildContentSecurityPolicy({
      convexHost: "striped-raven-123.convex.cloud",
      frameAncestors: "'self'",
    });

    expect(csp).toBe(
      "default-src 'self'; " +
        `script-src 'self' 'unsafe-inline' ${PADDLE_CDN}; ` +
        `style-src 'self' 'unsafe-inline' ${PADDLE_CDN}; ` +
        "img-src 'self' https://striped-raven-123.convex.cloud; " +
        "font-src 'self'; " +
        `connect-src 'self' https://striped-raven-123.convex.cloud wss://striped-raven-123.convex.cloud ${PADDLE_CDN}; ` +
        "media-src 'self'; " +
        `frame-src 'self' ${PADDLE_FRAME}; ` +
        "frame-ancestors 'self'; " +
        "worker-src 'none'; " +
        "base-uri 'self'; " +
        "form-action 'self'",
    );
  });

  it("omits the Convex origin from img-src and connect-src when no deployment is configured", () => {
    const csp = buildContentSecurityPolicy({
      convexHost: "",
      frameAncestors: "'self'",
    });

    expect(csp).toBe(
      "default-src 'self'; " +
        `script-src 'self' 'unsafe-inline' ${PADDLE_CDN}; ` +
        `style-src 'self' 'unsafe-inline' ${PADDLE_CDN}; ` +
        "img-src 'self'; " +
        "font-src 'self'; " +
        `connect-src 'self' ${PADDLE_CDN}; ` +
        "media-src 'self'; " +
        `frame-src 'self' ${PADDLE_FRAME}; ` +
        "frame-ancestors 'self'; " +
        "worker-src 'none'; " +
        "base-uri 'self'; " +
        "form-action 'self'",
    );
  });
});
