# Threadline

**[Open Threadline in your browser](https://afoll.github.io/twitter-drafter/)** — no download or sign-in required.

Draft Twitter/X threads with photos, GIFs and videos. Each post has a live counter for the standard 280-character limit.

![Threadline with a three-post example, live character counts and a highlighted link](docs/threadline.png)

## Get started

1. Select **New thread** and type or paste your first post.
2. Press **Ctrl+Enter** (**Cmd+Enter** on Mac) to add a post below the current one. Use **Split into posts** to break up long text while keeping recognized links and combined characters together. Drag a post number or use the post’s **⋯** menu to reorder.
3. Use the image button below a post, drop files onto the card or paste a screenshot into the text box. Choose **+ ALT** to describe an image. Attachments and descriptions don’t use any of your 280 characters.
4. Preview your thread, then copy each post into X. The clipboard contains text only. Select a thumbnail to download the original or copy its description, then attach it in X.

For offline use, right-click [Download Threadline](https://github.com/afoll/twitter-drafter/raw/refs/heads/main/index.html), choose **Save link as**, and open `index.html` in Chrome or Edge.

## Who can see my drafts?

Other visitors see their own drafts and the same three starter examples. Threadline stores text and metadata in local storage and original attachments in IndexedDB. It has no server for drafts and sends no draft content to GitHub or X.

Anyone using your browser profile can open your drafts. Other pages served from [the same origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy#cross-origin_data_storage_access), including other projects on `https://afoll.github.io`, can also access this browser storage. Use a separate profile on a shared computer. Threadline doesn’t encrypt drafts or backups.

## Back up or move drafts

The website, the downloaded file and different browser profiles have separate libraries. Clearing site data or ending a private browsing session can erase drafts.

1. Select **Thread options (⋯) → Back up all drafts**. Text-only libraries use JSON. Libraries with attachments use a single `.threadline` backup that includes the original files and their metadata. Keep backups private.
2. Open Threadline in the other browser or location. Choose **Thread options (⋯) → Import drafts**. Importing adds copies and keeps existing drafts.

## Attachments

Each post can hold up to four JPEG, PNG, WebP or MP4 files, or one GIF. Photos can be up to 5 MB, GIFs up to 15 MB and videos up to 512 MB, subject to available browser storage. X’s [photo and GIF guide](https://help.x.com/en/using-x/posting-gifs-and-pictures) lists a 5 MB limit for GIFs on mobile. Threadline warns about videos longer than the 140 seconds in [X’s web upload guide](https://help.x.com/en/using-x/x-videos). Final format and duration checks happen in X.

## How counting works

Threadline follows [X’s character counting rules](https://docs.x.com/fundamentals/counting-characters) using [twitter-text](https://github.com/twitter/twitter-text) and an updated emoji matcher. Each [recognized link](https://help.x.com/en/using-x/how-to-post-a-link) uses 23 characters, even a short one. Emoji sequences and most Chinese, Japanese, and Korean characters use two each. Counts include hashtags, typed mentions, line breaks, and optional post numbers.

Recognized links appear in purple. Use full URLs including `https://` for the most reliable results. X can change its link and emoji detection or reject a post for reasons beyond length. Review the thread in X before publishing.

## Contribute

Use Node.js 22 or newer with `Intl.Segmenter`. Run these commands from the repository root.

```sh
npm ci
npm test
npm run build
```

Edit files in `src/`, add regression tests in `test/`, then rerun the tests and build. Run `npm run test:browser` to exercise the generated file in a fresh headless Chrome session. Set the `BROWSER` environment variable to `msedge` to use an installed copy of Edge. Include the rebuilt file in your pull request so people can use it directly.

## License

[MIT](LICENSE). The generated HTML includes notices for bundled dependencies.
