const features = require('../../config/features');

const strategy = features.useTempPasswordOnboarding 
  ? require("./tempPasswordOnboarding") 
  : require("./invitationOnboarding");

module.exports = strategy;
