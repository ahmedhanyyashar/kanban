const forbidden = [
  [/\bCR-\d+\b/, "a change-request id"],
  [/^Claude-Session:/m, "an assistant session trailer"],
  [/^Co-Authored-By:.*\bClaude\b/im, "an assistant co-author trailer"],
];

export default {
  extends: ["@commitlint/config-conventional"],
  plugins: [
    {
      rules: {
        "no-internal-references": (parsed) => {
          const hit = forbidden.find(([pattern]) =>
            pattern.test(parsed.raw ?? ""),
          );
          return [
            !hit,
            hit
              ? `the message carries ${hit[1]}; commit messages hold only plain wording`
              : "",
          ];
        },
      },
    },
  ],
  rules: { "no-internal-references": [2, "always"] },
};
