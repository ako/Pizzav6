// What the server wrote: its log and, for what no screen can show or start, its database.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const LOG = path.join(__dirname, '../../.mxcli/runtime.log');
const DATABASE = process.env.GITPIZZA_DB || 'gitpizza';

/** The lines of the log node Simulation that contain a text, without time and level. Order numbers start again after a reset, so only what was written since. */
const serverLog = text => {
  const lines = fs.readFileSync(LOG, 'utf8').split('\n').filter(line => line.includes(' - Simulation: ')).map(line => line.split(' - Simulation: ')[1]);
  return lines.slice(Math.max(0, lines.findLastIndex(line => line.startsWith('RESET start')))).filter(line => line.includes(text));
};

/** Runs SQL on the database of the local app; values are passed apart from the text. Returns the rows. */
const sql = (text, values = {}) => execFileSync('psql',
  ['-h', 'localhost', '-U', 'mendix', '-d', DATABASE, '-qAt', '-v', 'ON_ERROR_STOP=1', ...Object.entries(values).flatMap(([k, v]) => ['-v', `${k}=${v}`])],
  { input: text, encoding: 'utf8', env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || 'mendix' } }).trim().split('\n');

/** The lines that the error page wrote. */
const incidents = () => fs.readFileSync(LOG, 'utf8').split('\n').filter(line => line.includes(' - Incident: '));

module.exports = { serverLog, incidents, sql };
