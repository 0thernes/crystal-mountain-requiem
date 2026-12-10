export default {
  extends: ['stylelint-config-standard-scss'],
  rules: {
    // Bootstrap 5 is consumed through Sass @import.
    'scss/load-partial-extension': null,
    'at-rule-no-deprecated': null,
    'selector-class-pattern': null,
    'no-descending-specificity': null,
  },
};
