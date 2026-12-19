'use strict';
/**
 * db.js — explorer model: database handle.
 * ozmos.db copy lives in ../data/ozmos.db on the box (preview copy;
 * canonical move waits for oz's flip). path override: EXPLORER_DB.
 * node:sqlite (built in, zero deps). WAL so external inserts
 * (pipeline, proof tests) are visible without a restart.
 */
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.EXPLORER_DB
  || path.join(__dirname, '..', 'data', 'ozmos.db');

let db = null;
function getDb() {
  if (!db) {
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  }
  return db;
}

module.exports = { getDb, DB_PATH };
