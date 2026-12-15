const path = require('node:path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const email = 'ayari.hakim1@gmail.com';

async function promptPassword(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Cette commande doit être exécutée dans un terminal interactif.');
  }

  process.stdout.write(prompt);
  input.setRawMode(true);
  input.resume();
  input.setEncoding('utf8');

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (callback, result) => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      callback(result);
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          finish(reject, new Error('Configuration annulée.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish(resolve, value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
        } else if (character >= ' ') {
          value += character;
        }
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  const password = await promptPassword(`Mot de passe admin pour ${email} (12 caractères minimum) : `);
  const confirmation = await promptPassword('Confirmez le mot de passe admin : ');
  if (password.length < 12) throw new Error('Le mot de passe doit contenir au moins 12 caractères.');
  if (password !== confirmation) throw new Error('Les mots de passe ne correspondent pas.');

  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'jobagent',
    password: process.env.DB_PASSWORD || 'jobagent',
    database: process.env.DB_NAME || 'jobagent',
  });

  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM "admin_user" WHERE "email" = $1', [email]);
    if (existing.rowCount) throw new Error(`Le compte administrateur ${email} existe déjà.`);

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      'INSERT INTO "admin_user" ("email", "passwordHash") VALUES ($1, $2)',
      [email, passwordHash],
    );
    console.log(`Compte administrateur créé pour ${email}. Le mot de passe a été stocké sous forme hachée.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
