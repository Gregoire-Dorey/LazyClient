const path = require('path');
const Module = require('module');

const vendor = path.resolve(__dirname, '..', 'client-vendor', 'node_modules');

const originalNodeModulePaths = Module._nodeModulePaths;
Module._nodeModulePaths = function (from) {
  const paths = originalNodeModulePaths.call(this, from);
  if (!paths.includes(vendor)) {
    paths.unshift(vendor);
  }
  return paths;
};

require('./dist/main.js');
