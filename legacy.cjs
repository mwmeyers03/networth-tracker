// Keep the previous calculator and its defaults OUT of the distributed app.
// Override the development entry only for a deliberate local legacy session.
process.env.BABEL_ENV = process.env.NODE_ENV = 'development';
process.env.REACT_APP_ENABLE_FREE_WEB_LLM = 'false';
process.env.REACT_APP_LLM_MODE = 'local';
process.env.HOST = '127.0.0.1';
const paths = require('react-scripts/config/paths');
paths.appIndexJs = require('path').resolve(__dirname,'src/legacy.js');
require('react-scripts/scripts/start');
