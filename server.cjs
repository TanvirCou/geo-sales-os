const http = require('http');

// The order sync timer (src/instrumentation.ts) reads these, so set them even when the
// server is started without ecosystem.config.cjs
process.env.NODE_ENV = 'production';
const port = parseInt(process.env.PORT, 10) || 3010;
process.env.PORT = String(port);

const next = require('next');
const app = next({ dev: false, hostname: '0.0.0.0', port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = http.createServer((req, res) => {
    // Sanitize any multi-proxy header concatenation from Cloudflare + OpenLiteSpeed
    if (req.headers['x-forwarded-host']) {
      req.headers['x-forwarded-host'] = req.headers['x-forwarded-host'].split(',')[0].trim();
    }
    if (req.headers['x-forwarded-proto']) {
      req.headers['x-forwarded-proto'] = req.headers['x-forwarded-proto'].split(',')[0].trim();
    }
    if (req.headers['host'] && req.headers['host'].includes(',')) {
      req.headers['host'] = req.headers['host'].split(',')[0].trim();
    }
    if (req.headers['origin'] && req.headers['origin'].includes(',')) {
      req.headers['origin'] = req.headers['origin'].split(',')[0].trim();
    }

    handle(req, res);
  });

  server.listen(port, (err) => {
    if (err) throw err;
    console.log(`> GeoSales OS custom server ready on http://localhost:${port}`);
  });
});
