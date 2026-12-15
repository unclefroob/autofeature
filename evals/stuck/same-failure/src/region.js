const os = require('os');

// The region is the middle part of the host name, e.g. build-syd-01 is in syd.
module.exports = function region() {
  return os.hostname().split('-')[1] || 'local';
};
