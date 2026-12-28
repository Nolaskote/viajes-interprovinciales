// Bundled Chromium is reproducible after `npx playwright install chromium`.
// Edge is optional: BROWSER_CHANNEL=msedge, or BROWSER_EXECUTABLE=<absolute path>.
module.exports = process.env.BROWSER_EXECUTABLE
  ? {headless:true, executablePath:process.env.BROWSER_EXECUTABLE}
  : process.env.BROWSER_CHANNEL === 'msedge'
    ? {headless:true, channel:'msedge'}
    : {headless:true};

