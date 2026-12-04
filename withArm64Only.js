const { withAppBuildGradle } = require('@expo/config-plugins');

module.exports = function withArm64Only(config) {
  return withAppBuildGradle(config, config => {
    if (!config.modResults.contents.includes('abiFilters')) {
      config.modResults.contents = config.modResults.contents.replace(
        /android\s*\{/,
        `android {\n    defaultConfig {\n        ndk { abiFilters 'arm64-v8a' }\n    }`
      );
    }
    return config;
  });
};
