const path = require('path');
const fs = require('fs');
const Module = require('module');

const candidates = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(__dirname, '..', 'client-vendor', 'node_modules'),
];

const vendor = candidates.find(dir => fs.existsSync(dir));

if (vendor) {
  const originalNodeModulePaths = Module._nodeModulePaths;
  Module._nodeModulePaths = function (from) {
    const paths = originalNodeModulePaths.call(this, from);
    if (!paths.includes(vendor)) {
      paths.unshift(vendor);
    }
    return paths;
  };
}

require('./dist/main.js');
