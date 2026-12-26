# Privacy note: draft for review

**Not published.** Written from what the code does on 2026-12-26. It is not legal advice.

## For the owner to settle first

1. **A contact address.** Marked `[contact]` below.
2. **Who runs the site.** Marked `[name]` below. Privacy laws such as the GDPR usually ask for a name.
3. **Cloudflare logs.** The relay's own code logs and stores nothing. Check in the dashboard whether logging is on for
   the Worker, and for how long; the text below assumes it is off.
4. **Children.** The text does not mention age. If you aim the game at children, get advice first.

## The text

> # Privacy
>
> Schness has no accounts, no ads and no tracking. `[name]` runs it.
>
> ## What stays on your device
>
> Your browser keeps your settings, your finished lessons, your puzzle settings and the games you played. An online match
> in progress is kept in its tab, so that a reload can go on with it. None of this is sent to us. Clearing the site's data
> in your browser deletes it.
>
> ## When you open the site
>
> GitHub Pages hosts the site. Like any web host, GitHub sees your IP address and may log it.
> See [GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement).
>
> ## When you play a friend
>
> Playing the bot, the puzzles and the library need none of this. An online match does:
>
> - **Finding each other.** Your browser contacts public servers run by other people (Nostr relays). They see your IP
>   address and that you are looking for a match. The connection details you exchange through them are encrypted with a
>   key made from the match link, so keep that link between the two of you.
> - **Setting up the link.** Google and Cloudflare servers tell your browser its public address, so they see it too.
> - **Playing.** Moves and chat go directly between the two browsers, encrypted. **Your opponent's browser therefore
>   learns your IP address**, which can show roughly where you are.
> - **When there is no direct link.** Moves and chat then go through our relay, which runs on Cloudflare. The connection to
>   it is encrypted, but the relay itself could read what passes. It passes messages on and does not store them.
>   Cloudflare sees your IP address.
> - **Voice and video.** They are off until you turn them on. They go directly to your opponent, never through our relay,
>   and Schness does not record them. Your opponent could.
>
> We keep no copy of your matches, chat or calls. Chat is gone when the match page closes.
>
> ## Questions
>
> Write to `[contact]`.

## 日本語（下書き）

> # プライバシー
>
> Schnessにはアカウントも広告も追跡もありません。運営者は`[name]`です。
>
> ## 端末に保存されるもの
>
> 設定、終えた練習、パズルの設定、対局の記録はブラウザに保存されます。進行中のオンライン対局は、再読み込みしても続けられるよう、そのタブに保存されます。運営者には送信されません。ブラウザでサイトのデータを消去すると削除されます。
>
> ## サイトを開くとき
>
> サイトはGitHub Pagesで公開しています。一般的なウェブサーバーと同じく、GitHubにはあなたのIPアドレスが伝わり、記録されることがあります。詳しくは[GitHubのプライバシーに関する声明](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)をご覧ください。
>
> ## 友達と対局するとき
>
> ボットとの対局、パズル、ライブラリでは、以下の通信は行いません。
>
> - **相手を探す：** 第三者が運営する公開サーバー（Nostrリレー）に接続します。サーバーには、あなたのIPアドレスと、対局相手を探していることが伝わります。やり取りする接続情報は、対局リンクから作る鍵で暗号化されます。リンクは二人の間だけで共有してください。
> - **接続の準備：** GoogleとCloudflareのサーバーが、あなたの公開IPアドレスをブラウザに知らせます。そのため、両社にもIPアドレスが伝わります。
> - **対局中：** 指し手とチャットは暗号化され、二人のブラウザ間で直接送られます。**そのため、相手のブラウザにあなたのIPアドレスが伝わります。** IPアドレスから、おおよその地域がわかることがあります。
> - **直接つながらないとき：** 指し手とチャットは、Cloudflare上の当サイトの中継サーバーを通ります。中継サーバーまでの通信は暗号化されますが、中継サーバー自体は内容を読める仕組みです。内容は転送するだけで、保存しません。CloudflareにはIPアドレスが伝わります。
> - **音声とビデオ：** 自分でオンにするまで使われません。相手に直接送られ、当サイトの中継サーバーは通りません。Schnessは録音も録画もしませんが、相手が記録する可能性はあります。
>
> 対局、チャット、通話の内容を運営者が保存することはありません。チャットは対局ページを閉じると消えます。
>
> ## お問い合わせ
>
> `[contact]`までご連絡ください。

## Where each statement comes from

| Statement | Source |
|---|---|
| No accounts, ads or tracking | No such code; the page's security policy only allows scripts from the site itself |
| What the browser keeps | `src/settings.js`, `src/saved-games.js`, `src/puzzle-ui.js`, `src/match.js` |
| Public servers, and the encrypted connection details | `vendor/p2p-core/src/relays.js`, `vendor/p2p-core/vendor/trystero/src/` |
| Google and Cloudflare address servers | `vendor/p2p-core/vendor/trystero/src/strategy.js` |
| The relay reads and forwards, and does not store | `cloudflare/worker.mjs` and `protocol.mjs` in `KakkoiDev/p2p-core` |
| Voice and video are direct only | `src/net.js`, `src/communication.js` |

## To publish it

A `privacy.html` with this text in both languages, and a link to it from the home page and from "Play a friend", before
the first connection is made.
