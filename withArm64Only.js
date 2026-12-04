const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

module.exports = function withArm64Only(config) {
  config = withGradleProperties(config, config => {
    const properties = config.modResults;
    if (!properties.some(item => item.key === 'android.enableMinifyInReleaseBuilds')) {
      properties.push({ type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'true' });
      properties.push({ type: 'property', key: 'android.enableShrinkResourcesInReleaseBuilds', value: 'true' });
    }
    return config;
  });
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
