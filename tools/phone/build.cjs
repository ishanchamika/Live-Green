const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'mobile-build');
const home = require('node:os').homedir();
const exe = process.platform === 'win32' ? '.exe' : '';
const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || home, 'Android/Sdk');
const tools = path.join(sdk, 'build-tools/35.0.0');
const platform = path.join(sdk, 'platforms/android-35/android.jar');
const javaHome = [
  process.env.LIVE_GREEN_JDK,
  path.join(home, '.jdks/corretto-17.0.12'),
  process.env.JAVA_HOME,
].find((dir) => dir && fs.existsSync(path.join(dir, 'bin/javac' + exe)));
const key = path.join(home, '.android/live-green-preview.jks');
const mode = process.argv[2];
const live = mode === 'live' || mode === 'live-apk';
const id = live ? 'com.livegreen.live' : 'com.livegreen.preview';
const apk = path.join(out, live ? 'Live-Green-Live.apk' : 'Live-Green-Test.apk');
const adb = path.join(sdk, 'platform-tools/adb.exe');
const port = 'tcp:8123';
const cli = path.join(root, 'node_modules/@angular/cli/bin/ng.js');

function run(exe, args, cwd = root, capture = false) {
  const p = spawnSync(exe, args, { cwd, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8' });
  if (p.error) throw p.error;
  if (p.status !== 0) throw Error(p.stderr || path.basename(exe) + ' failed. See output above.');
  return p.stdout;
}

function build() {
  if (!javaHome || !fs.existsSync(platform)) throw Error('Install SDK 35 and set LIVE_GREEN_JDK to a JDK 17 folder.');
  if (mode !== 'unsigned' && !fs.existsSync(key)) throw Error('Restore your original test signing key at ' + key);
  if (!live) run(process.execPath, [cli, 'build']);
  fs.mkdirSync(out, { recursive: true });
  const temp = fs.mkdtempSync(path.join(out, 'stage-'));
  try {
    const tool = (name, ...args) => run(path.join(tools, name + exe), args, temp);
    const jdk = (name, ...args) => run(path.join(javaHome, 'bin', name + exe), args, temp);
    const sign = (...args) => jdk('java', '-jar', path.join(tools, 'lib/apksigner.jar'), ...args);
    const version = Math.floor(Date.now() / 1000) - 1700000000;
    let manifest = fs
      .readFileSync(path.join(__dirname, 'AndroidManifest.xml'), 'utf8')
      .replace('versionCode="1"', 'versionCode="' + version + '"')
      .replace('1.0-test', 'test-' + version);
    if (live)
      manifest = manifest
        .replaceAll('com.livegreen.preview', id)
        .replace('Live Green Test', 'Live Green Live')
        .replace(/<service [^>]+\/>/, '')
        .replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"');
    fs.writeFileSync(path.join(temp, 'AndroidManifest.xml'), manifest);
    fs.copyFileSync(
      path.join(__dirname, live ? 'Live.java' : 'MainActivity.java'),
      path.join(temp, 'MainActivity.java'),
    );
    for (const name of ['classes', 'dex']) fs.mkdirSync(path.join(temp, name));
    tool('aapt2', 'compile', '--dir', path.join(__dirname, 'res'), '-o', 'res.zip');
    tool('aapt2', 'link', '-I', platform, '--manifest', 'AndroidManifest.xml', '-o', 'test.apk', 'res.zip');
    jdk(
      'javac',
      '-source',
      '8',
      '-target',
      '8',
      '-classpath',
      platform,
      '-d',
      'classes',
      'MainActivity.java',
      path.join(__dirname, 'PhotoActivity.java'),
      path.join(__dirname, 'BackupWriter.java'),
      path.join(__dirname, 'DriveJob.java'),
      path.join(__dirname, 'PhotoProvider.java'),
    );
    jdk('jar', 'cf', 'classes.jar', '-C', 'classes', '.');
    jdk(
      'java',
      '-cp',
      path.join(tools, 'lib/d8.jar'),
      'com.android.tools.r8.D8',
      '--lib',
      platform,
      '--min-api',
      '26',
      '--output',
      'dex',
      'classes.jar',
    );
    const extra = [];
    if (!live) {
      fs.cpSync(path.join(root, 'www'), path.join(temp, 'assets'), { recursive: true });
      if (!fs.existsSync(path.join(temp, 'assets/index.html'))) throw Error('Missing www/index.html');
      extra.push('assets');
    }
    jdk('jar', 'uf', 'test.apk', ...extra, '-C', 'dex', 'classes.dex');
    tool('zipalign', '-f', '4', 'test.apk', 'aligned.apk');
    if (mode === 'unsigned') {
      fs.copyFileSync(path.join(temp, 'aligned.apk'), path.join(out, 'unsigned.apk'));
      return;
    }
    sign('sign', '--ks', key, '--ks-pass', 'pass:android', '--out', 'signed.apk', 'aligned.apk');
    sign('verify', '--verbose', 'signed.apk');
    fs.copyFileSync(path.join(temp, 'signed.apk'), apk);
    console.log('Verified APK: ' + apk);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  if (!['unsigned', 'apk', 'install', 'live', 'live-apk'].includes(mode)) throw Error('Choose unsigned, apk, install, live or live-apk.');
  const usb = (...args) => run(adb, ['-d', ...args]);
  if (mode === 'install' || mode === 'live') usb('get-state');
  build();
  if (mode === 'unsigned' || mode === 'apk' || mode === 'live-apk') return;
  usb('install', '-r', apk);
  const launch = () => usb('shell', 'am', 'start', '-S', '-n', id + '/.MainActivity');
  if (!live) return launch();
  const url = 'http://127.0.0.1:8123/';
  const server = spawn(process.execPath, [cli, 'serve', '--host', '127.0.0.1', '--port', '8123', '--live-reload'], {
    cwd: root,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  let active = false,
    closed = false;
  const stop = () => {
    if (!closed) server.kill();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.once('exit', (code) => {
    closed = true;
    if (active) spawnSync(adb, ['-d', 'reverse', '--remove', port], { stdio: 'ignore' });
    if (code) process.exitCode = 1;
  });
  try {
    while (!closed) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null);
      if (!response?.ok || closed) continue;
      if (!(await response.text()).includes('Live Green Agri Solutions'))
        throw Error('Unexpected server on port 8123.');
      const mappings = run(adb, ['-d', 'reverse', '--list'], root, true);
      if (!mappings.split(/\r?\n/).some((line) => line.trim().endsWith('tcp:8123 tcp:8123')))
        usb('reverse', '--no-rebind', port, port);
      active = true;
      launch();
      console.log('Live Green Live is connected. Save in VS Code to reload. Ctrl+C stops preview.');
      return;
    }
  } catch (error) {
    stop();
    throw error;
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
