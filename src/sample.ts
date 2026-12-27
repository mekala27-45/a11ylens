export const SAMPLE_BAD = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, user-scalable=no">
<title></title>
<style>
  .muted { color: #9ca3af; background: #ffffff; }
  .hero { background: #1e1b4b; color: #e0e7ff; }
  .ghost:focus { outline: none; }
</style>
</head>
<body>
<header><nav><a href="/">Home</a> <a href="/shop">Shop</a></nav></header>
<div class="hero"><h1>Checkout</h1><p>Almost done.</p></div>
<h3>Your cart</h3>
<img src="shoes.png">
<img src="banner.jpg" alt="image of a sale banner">
<p class="muted">Free returns within 30 days, no questions asked.</p>
<form>
  <input type="email" name="email" placeholder="Email address">
  <input type="text" id="coupon" name="coupon">
  <label for="missing-field">Gift note</label>
  <div class="btn" onclick="pay()">Pay now</div>
  <button class="ghost" tabindex="3"><svg viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg></button>
  <a href="/help">click here</a>
  <span role="checkbox">Save my card</span>
  <div aria-hidden="true"><a href="/secret">Hidden deal</a></div>
</form>
<table>
  <tr><td>Item</td><td>Price</td></tr>
  <tr><td>Runner shoes</td><td>89</td></tr>
  <tr><td>Socks</td><td>9</td></tr>
</table>
<video src="promo.mp4" autoplay></video>
<iframe src="/chat"></iframe>
<div id="total">Total 98</div>
<div id="total">Total 98</div>
</body>
</html>
`;

export const SAMPLE_CLEAN = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Trail running shoes, sizing guide</title>
<style>
  body { color: #111827; background: #ffffff; }
  .note { color: #374151; }
  a:focus-visible, button:focus-visible, input:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
</style>
</head>
<body>
<a href="#main">Skip to main content</a>
<header><nav aria-label="Primary"><a href="/">Home</a> <a href="/shoes">Shoes</a></nav></header>
<main id="main">
  <h1>Trail running shoes</h1>
  <h2>Sizing</h2>
  <p class="note">Order half a size up for long descents.</p>
  <img src="shoe.jpg" alt="Blue trail shoe with deep lugs on the sole">
  <img src="divider.png" alt="">
  <form>
    <label for="email">Email address</label>
    <input type="email" id="email" name="email" autocomplete="email" required>
    <fieldset>
      <legend>Preferred fit</legend>
      <label><input type="radio" name="fit" value="snug"> Snug</label>
      <label><input type="radio" name="fit" value="roomy"> Roomy</label>
    </fieldset>
    <button type="submit">Join the waitlist</button>
  </form>
  <table>
    <caption>Shoe sizes in centimetres</caption>
    <tr><th scope="col">US size</th><th scope="col">Foot length</th></tr>
    <tr><td>9</td><td>27.1</td></tr>
    <tr><td>10</td><td>28.0</td></tr>
  </table>
  <video src="fit.mp4" controls><track kind="captions" src="fit.vtt" srclang="en" label="English"></video>
</main>
<footer><p>Built for runners.</p></footer>
</body>
</html>
`;
