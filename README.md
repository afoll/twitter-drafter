# Threadline

**[Open Threadline in your browser](https://afoll.github.io/twitter-drafter/)** — no download or sign-in required.

Draft Twitter/X threads with a live counter for the standard 280-character limit on each post.

![Threadline with a three-post example, live character counts and a highlighted link](docs/threadline.png)

## Get started

1. Select **New thread** and type or paste your first post.
2. Press **Ctrl+Enter** (**Cmd+Enter** on Mac) to add a post below the current one. Use **Split into posts** to break up long text while keeping recognized links and combined characters together. Drag a post number or use the post’s **⋯** menu to reorder.
3. Copy individual posts into X’s thread composer, or copy the whole thread as text. Attach media and publish in X.

For offline use, right-click [Download Threadline](https://github.com/afoll/twitter-drafter/raw/refs/heads/main/index.html), choose **Save link as**, and open `index.html` in Chrome or Edge.

## Keep your drafts

Threadline autosaves drafts in your browser. The GitHub Pages site and the offline file have separate draft libraries. Reopen the same site or file in the same browser profile to keep editing.

To transfer drafts, choose **Thread options (⋯) → Back up all drafts** where you wrote them. Open the other version and choose **Thread options (⋯) → Import drafts** to select the JSON file. Importing adds copies and keeps existing drafts. Keep the backup private because it contains your drafts in plain text.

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
