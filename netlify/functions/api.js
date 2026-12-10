/* Netlify Functions entry point: runs the same Express app as `npm start`,
   but per request instead of on a listening port. */
const serverless = require('serverless-http');
const app = require('../../server.js');

module.exports.handler = serverless(app);
