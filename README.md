# IT4403_Project
This is the group project for Fall '26, IT 4403
Due 12/6

## Features included
1. Popular movies on initial load.
2. Movie title search.
3. Genre filtering.
4. Sorting and API pagination.
5. Detailed movie view with overview, runtime, genres, rating, and featured cast.
6. Favorites stored with browser `localStorage`.
7. True SPA navigation: content changes without full-page reloads.
8. Loading, no-results, authentication, rate-limit, and server-error handling.
9. Responsive desktop/mobile design.
10. Accessibility features.

## Still needed 12/2
## 1. Initial testing
## 2. Accessibility testing
The professor requires a tool such as WAVE.
## 3. TMDB attribution
TMDB requires attribution for use of its API/data. This project already includes the required text notice:
> This product uses the TMDB API but is not endorsed or certified by TMDB.
download an **approved TMDB logo** from TMDB's official branding/attribution resources
TMDB: https://www.themoviedb.org/



## Common Movie Card format so all matches:
<article class="movie-card">

    <img
        src="poster.jpg"
        alt="Movie title poster">

    <h3>Movie Title</h3>

    <p>
        Release Date: 2026
    </p>

    <button>
        View Details
    </button>

    <button>
        Add to Favorites
    </button>

</article>
