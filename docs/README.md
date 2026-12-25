<p align="center">
  <a href="https://macrogames.app"><img src="images/banner.webp" alt="Macro" width="100%"></a>
</p>

<h3 align="center">Keep track of every game you play</h3>

<p align="center">
  Your catalog, reviews, guides, and playlists, all in one place.
</p>

<p align="center">
  <a href="https://macrogames.app"><b>Open Macro</b></a>
  &nbsp;·&nbsp;
  <a href="#features">Features</a>
  &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a>
</p>

<br>

Macro is an online video game catalog that keeps track of all of the your video games. With game history being split across many platforms, Macro is a home for it all. Log what you've played, see what your friends are playing, and see what others think all in one place.

<p>
  <img src="images/showcase.webp" alt="The Macro home page on a laptop, showing trending games, next to a playlist on a phone" width="100%">
</p>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="images/catalog.webp" alt="A catalog of game covers sorted into playing and completed">
      <h3>Catalog</h3>
      <p>Log what you're playing and what you've finished, along with your hours.</p>
    </td>
    <td width="50%" valign="top">
      <img src="images/genres.webp" alt="A six-sided graph of most played genres, led by adventure and role-playing">
      <h3>Most played genres</h3>
      <p>Your profile draws a graph from the games in your catalog.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="images/reviews.webp" alt="A NieR: Automata review by niko with a reply from beanlock, and a Devil May Cry 5 review by theonryo with a reply from thebeegyoshi">
      <h3>Reviews</h3>
      <p>Rate a game, write a review, and talk about it with others.</p>
    </td>
    <td width="50%" valign="top">
      <img src="images/playlists.webp" alt="A playlist of seven games called Play if you are real">
      <h3>Playlists</h3>
      <p>Curate the perfect selections for any theme, mood, or collection.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="images/guides.webp" alt="A Devil May Cry 5 guide shown twice, as readers see it and in the editor">
      <h3>Guides</h3>
      <p>Create guides filled with your own knowledge, then share them with the community.</p>
    </td>
  </tr>
</table>

### Share cards

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="images/shared-review.png" alt="A share card for a Path of Exile 2 review by shlissik, rated 9 out of 10">
      <p><b>A review</b></p>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="images/shared-profile.png" alt="A share card for shlissik's profile, with stats, favorite games, and a genre graph">
      <p><b>Your profile</b></p>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="images/shared-top.png" alt="A share card of shlissik's five top rated games, led by Pokémon Y">
      <p><b>Your top rated games</b></p>
    </td>
  </tr>
  <tr>
    <td colspan="3" align="center">
      <p>Share your profile, reviews, and top rated games with others.</p>
    </td>
  </tr>
</table>

### There's also

- **Home:** trending games, top new releases, and the most anticipated games.
- **For You and Following:** posts picked from games you're interested in and the people you follow.
- **Private accounts:** approve who can see your activity.

## How it works

<p>
  <img src="images/how-it-works.webp" alt="Diagram: the React site talks to an Express API, which uses Azure SQL, Azure Cosmos DB, and IGDB. Firebase handles sign-in and Azure Storage holds pictures." width="100%">
</p>

| Folder | Content |
| --- | --- |
| [`Macro/client`](../Macro/client) | The site |
| [`Macro/server`](../Macro/server) | The API |
| [`Macro/scripts`](../Macro/scripts) | Imports games from IGDB |

Pushing to `main` builds and redeploys the site and the API.

## Team

Created by Matthew Bangit, Yohannes Gebrechirstos, Isa Ansari and Albert Acol.

<sub>Game data comes from <a href="https://www.igdb.com">IGDB</a>.</sub>
