## Summary

<!-- Describe what changed, why, and how it affects Paperback users. -->

## Testing

<!-- Describe what you checked and the results. Mention any tests blocked by
Cloudflare or site downtime and what you verified in Paperback instead. -->

## Checklist

- [ ] I followed the [TruyenViet contributing guidelines](https://github.com/AlanNois/truyenviet-0.9/blob/0.9/stable/.github/CONTRIBUTING.md) and [AI tool use policy](https://github.com/AlanNois/truyenviet-0.9/blob/0.9/stable/.github/AI_TOOL_POLICY.md).
- [ ] My commits follow Conventional Commits, with the extension name as the scope when applicable.
- [ ] `npm run conformance` passes.

### Extension changes

<!-- Remove items that don't apply. For documentation-only changes, remove
this section. Replace EXTENSION_NAME with the folder name under src/. -->

- [ ] For a new extension, I generated tests with `npx paperback-cli test --generate EXTENSION_NAME`.
- [ ] For an update, I bumped `version` in each changed extension’s `pbconfig.ts` once for this PR.
- [ ] For a 0.8 port, I checked that the extension, manga and chapter IDs match the 0.8 release.
- [ ] I ran `npm test -- EXTENSION_NAME` for each changed extension, or `npm test` for shared changes.
- [ ] I ran `npm run serve` and verified the affected features in Paperback 0.9.
