$(document).ready(function () {
    "use strict";

    // =========================================
    // APPLICATION SETTINGS AND STATE
    // =========================================

    const BASE_URL = "https://api.themoviedb.org/3";
    const IMAGE_URL = "https://image.tmdb.org/t/p/w500";
    const PLACEHOLDER_POSTER = "images/placeholder-poster.svg";
    const FAVORITES_KEY = "movieDiscoveryFavorites";

    const config = window.TMDB_CONFIG || {};

    const state = {
        currentView: "#home-view",
        returnView: "#home-view",
        query: "",
        genreId: "",
        genreName: "",
        popularPage: 1,
        popularTotalPages: 1,
        searchPage: 1,
        searchTotalPages: 1,
        genrePage: 1,
        genreTotalPages: 1,
        lists: {
            popular: [],
            search: [],
            genre: [],
            favorites: []
        }
    };

    // =========================================
    // AUTHENTICATION HELPERS
    // =========================================

    function hasCredential() {
        return Boolean(config.API_READ_ACCESS_TOKEN || config.API_KEY);
    }

    function apiRequest(path, data = {}) {
        const options = {
            url: BASE_URL + path,
            method: "GET",
            data: Object.assign({ language: "en-US" }, data),
            headers: { accept: "application/json" }
        };

        if (config.API_READ_ACCESS_TOKEN) {
            options.headers.Authorization = "Bearer " + config.API_READ_ACCESS_TOKEN;
        } else if (config.API_KEY) {
            options.data.api_key = config.API_KEY;
        }

        return $.ajax(options);
    }

    function credentialMessage() {
        return "TMDB credential missing. Open js/config.js and add your TMDB API Read Access Token or v3 API key.";
    }

    // =========================================
    // SPA NAVIGATION
    // =========================================

    function showView(viewId, moveFocus = true) {
        $(".app-view").attr("hidden", true);
        $(viewId).removeAttr("hidden");

        $(".nav-button").removeClass("active");
        $(".nav-button[data-view='" + viewId + "']").addClass("active");

        state.currentView = viewId;

        if (moveFocus) {
            const heading = $(viewId).find("h2").first();
            heading.attr("tabindex", "-1").trigger("focus");
        }
    }

    $(".nav-button").on("click", function () {
        const viewId = $(this).data("view");
        showView(viewId);

        if (viewId === "#home-view" && state.lists.popular.length === 0) {
            loadPopularMovies(1);
        }
        if (viewId === "#favorites-view") {
            displayFavorites();
        }
    });

    // =========================================
    // STATUS, ERROR, AND LOADING HELPERS
    // =========================================

    function setStatus(selector, message, type = "") {
        const element = $(selector);
        element.removeClass("error-message success-message loading-message");
        if (type) element.addClass(type + "-message");
        element.text(message);
    }

    function showLoading(selector, message = "Loading...") {
        setStatus(selector, message, "loading");
    }

    function showError(selector, message) {
        setStatus(selector, message, "error");
    }

    function clearStatus(selector) {
        setStatus(selector, "");
    }

    function handleAjaxError(xhr, statusSelector, fallbackMessage) {
        let message = fallbackMessage;

        if (xhr && xhr.status === 401) {
            message = "TMDB authentication failed. Check the credential in js/config.js.";
        } else if (xhr && xhr.status === 429) {
            message = "Too many TMDB requests were made. Please try again shortly.";
        } else if (xhr && xhr.status >= 500) {
            message = "TMDB is temporarily unavailable. Please try again later.";
        }

        showError(statusSelector, message);
    }

    // =========================================
    // MOVIE DATA HELPERS
    // =========================================

    function safeTitle(movie) {
        return movie && movie.title ? movie.title : "Untitled movie";
    }

    function posterUrl(path) {
        return path ? IMAGE_URL + path : PLACEHOLDER_POSTER;
    }

    function formatDate(dateString) {
        if (!dateString) return "Unavailable";
        const parts = dateString.split("-");
        if (parts.length !== 3) return dateString;
        return parts[1] + "/" + parts[2] + "/" + parts[0];
    }

    function formatRating(value) {
        const number = Number(value);
        return Number.isFinite(number) && number > 0 ? number.toFixed(1) + " / 10" : "Not rated";
    }

    function getSortValue(listName) {
        return $(".sort-select[data-list='" + listName + "']").val() || "default";
    }

    function sortMovies(movies, sortValue) {
        const sorted = movies.slice();

        if (sortValue === "rating-desc") {
            sorted.sort((a, b) => (Number(b.vote_average) || 0) - (Number(a.vote_average) || 0));
        } else if (sortValue === "date-desc") {
            sorted.sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
        } else if (sortValue === "title-asc") {
            sorted.sort((a, b) => safeTitle(a).localeCompare(safeTitle(b)));
        }

        return sorted;
    }

    // =========================================
    // FAVORITES HELPERS
    // =========================================

    function getFavorites() {
        try {
            const saved = localStorage.getItem(FAVORITES_KEY);
            return saved ? JSON.parse(saved) : [];
        } catch (error) {
            return [];
        }
    }

    function saveFavorites(favorites) {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    }

    function isFavorite(movieId) {
        return getFavorites().some(movie => Number(movie.id) === Number(movieId));
    }

    function favoriteRecord(movie) {
        return {
            id: movie.id,
            title: safeTitle(movie),
            poster_path: movie.poster_path || "",
            release_date: movie.release_date || "",
            vote_average: Number(movie.vote_average) || 0,
            overview: movie.overview || ""
        };
    }

    function addFavorite(movie) {
        const favorites = getFavorites();
        if (!favorites.some(item => Number(item.id) === Number(movie.id))) {
            favorites.push(favoriteRecord(movie));
            saveFavorites(favorites);
            setStatus("#global-status", safeTitle(movie) + " was added to favorites.", "success");
        }
        refreshFavoriteButtons(movie.id);
    }

    function removeFavorite(movieId) {
        const favorites = getFavorites().filter(item => Number(item.id) !== Number(movieId));
        saveFavorites(favorites);
        setStatus("#global-status", "Movie removed from favorites.", "success");
        refreshFavoriteButtons(movieId);

        if (state.currentView === "#favorites-view") {
            displayFavorites();
        }
    }

    function refreshFavoriteButtons(movieId) {
        const saved = isFavorite(movieId);
        $(".favorite-button[data-id='" + movieId + "']")
            .text(saved ? "Remove Favorite" : "Add to Favorites")
            .attr("aria-pressed", saved ? "true" : "false");
    }

    // =========================================
    // REUSABLE MOVIE CARD
    // =========================================

    function createMovieCard(movie, allowRemove = false) {
        const card = $("<article>").addClass("movie-card");
        const posterWrap = $("<div>").addClass("poster-wrap");
        const image = $("<img>", {
            class: "movie-poster",
            src: posterUrl(movie.poster_path),
            alt: "Poster for " + safeTitle(movie),
            loading: "lazy"
        });

        image.on("error", function () {
            $(this).attr("src", PLACEHOLDER_POSTER);
        });

        posterWrap.append(image);

        const body = $("<div>").addClass("card-body");
        $("<h3>").text(safeTitle(movie)).appendTo(body);
        $("<p>").addClass("card-meta").text("Release: " + formatDate(movie.release_date)).appendTo(body);
        $("<p>").addClass("card-meta").text("Rating: " + formatRating(movie.vote_average)).appendTo(body);

        const actions = $("<div>").addClass("card-actions");
        $("<button>", {
            type: "button",
            class: "card-button primary details-button",
            text: "View Details",
            "data-id": movie.id
        }).appendTo(actions);

        const saved = isFavorite(movie.id);
        $("<button>", {
            type: "button",
            class: "card-button secondary favorite-button",
            text: allowRemove || saved ? "Remove Favorite" : "Add to Favorites",
            "data-id": movie.id,
            "aria-pressed": saved ? "true" : "false"
        }).data("movie", favoriteRecord(movie)).appendTo(actions);

        body.append(actions);
        card.append(posterWrap, body);
        return card;
    }

    function renderMovies(movies, containerSelector, listName, allowRemove = false) {
        const container = $(containerSelector).empty();
        const sorted = sortMovies(movies, getSortValue(listName));

        if (!sorted.length) {
            $("<p>").addClass("empty-state").text("No movies are available for this view.").appendTo(container);
            return;
        }

        sorted.forEach(movie => container.append(createMovieCard(movie, allowRemove)));
    }

    $(".sort-select").on("change", function () {
        const listName = $(this).data("list");
        const selectorMap = {
            popular: "#popular-results",
            search: "#search-results",
            genre: "#genre-results",
            favorites: "#favorites-results"
        };
        renderMovies(state.lists[listName] || [], selectorMap[listName], listName, listName === "favorites");
    });

    // =========================================
    // PAGINATION
    // =========================================

    function renderPagination(containerSelector, page, totalPages, loadFunction) {
        const container = $(containerSelector).empty();
        const safeTotal = Math.max(1, Math.min(Number(totalPages) || 1, 500));

        if (safeTotal <= 1) return;

        const previous = $("<button>", {
            type: "button",
            class: "page-button",
            text: "Previous",
            disabled: page <= 1
        }).on("click", () => loadFunction(page - 1));

        const next = $("<button>", {
            type: "button",
            class: "page-button",
            text: "Next",
            disabled: page >= safeTotal
        }).on("click", () => loadFunction(page + 1));

        const pageText = $("<span>").text("Page " + page + " of " + safeTotal);
        container.append(previous, pageText, next);
    }

    // =========================================
    // POPULAR MOVIES
    // =========================================

    function loadPopularMovies(page = 1) {
        if (!hasCredential()) {
            showError("#popular-status", credentialMessage());
            return;
        }

        showLoading("#popular-status", "Loading popular movies...");
        $("#popular-results").empty();

        apiRequest("/movie/popular", { page: page })
            .done(function (data) {
                state.popularPage = data.page || page;
                state.popularTotalPages = data.total_pages || 1;
                state.lists.popular = data.results || [];
                clearStatus("#popular-status");
                renderMovies(state.lists.popular, "#popular-results", "popular");
                renderPagination("#popular-pagination", state.popularPage, state.popularTotalPages, loadPopularMovies);
            })
            .fail(function (xhr) {
                handleAjaxError(xhr, "#popular-status", "Unable to load popular movies.");
            });
    }

    // =========================================
    // SEARCH
    // =========================================

    function searchMovies(query, page = 1) {
        const cleanQuery = String(query || "").trim();

        if (!cleanQuery) {
            showError("#search-status", "Please enter a movie title.");
            return;
        }
        if (!hasCredential()) {
            showError("#search-status", credentialMessage());
            return;
        }

        state.query = cleanQuery;
        showLoading("#search-status", "Searching for movies...");
        $("#search-results, #search-pagination").empty();

        apiRequest("/search/movie", {
            query: cleanQuery,
            page: page,
            include_adult: false
        })
            .done(function (data) {
                state.searchPage = data.page || page;
                state.searchTotalPages = data.total_pages || 1;
                state.lists.search = data.results || [];
                clearStatus("#search-status");
                $("#search-summary").text((data.total_results || 0) + " result(s) found for “" + cleanQuery + "”.");
                renderMovies(state.lists.search, "#search-results", "search");
                renderPagination("#search-pagination", state.searchPage, state.searchTotalPages, function (newPage) {
                    searchMovies(state.query, newPage);
                });
            })
            .fail(function (xhr) {
                handleAjaxError(xhr, "#search-status", "Unable to search for movies.");
            });
    }

    $("#search-form").on("submit", function (event) {
        event.preventDefault();
        searchMovies($("#search-box").val(), 1);
    });

    // =========================================
    // GENRES AND DISCOVERY
    // =========================================

    function loadGenres() {
        if (!hasCredential()) {
            showError("#genre-status", credentialMessage());
            return;
        }

        apiRequest("/genre/movie/list")
            .done(function (data) {
                const select = $("#genre-select");
                (data.genres || []).forEach(function (genre) {
                    $("<option>", { value: genre.id, text: genre.name }).appendTo(select);
                });
            })
            .fail(function (xhr) {
                handleAjaxError(xhr, "#genre-status", "Unable to load movie genres.");
            });
    }

    function loadMoviesByGenre(genreId, page = 1) {
        if (!genreId) {
            state.lists.genre = [];
            $("#genre-results, #genre-pagination").empty();
            $("#genre-summary").text("Choose a genre to display movies.");
            return;
        }
        if (!hasCredential()) {
            showError("#genre-status", credentialMessage());
            return;
        }

        state.genreId = genreId;
        state.genreName = $("#genre-select option:selected").text();
        showLoading("#genre-status", "Loading " + state.genreName + " movies...");
        $("#genre-results, #genre-pagination").empty();

        apiRequest("/discover/movie", {
            with_genres: genreId,
            sort_by: "popularity.desc",
            include_adult: false,
            include_video: false,
            page: page
        })
            .done(function (data) {
                state.genrePage = data.page || page;
                state.genreTotalPages = data.total_pages || 1;
                state.lists.genre = data.results || [];
                clearStatus("#genre-status");
                $("#genre-summary").text((data.total_results || 0) + " " + state.genreName + " movie result(s).");
                renderMovies(state.lists.genre, "#genre-results", "genre");
                renderPagination("#genre-pagination", state.genrePage, state.genreTotalPages, function (newPage) {
                    loadMoviesByGenre(state.genreId, newPage);
                });
            })
            .fail(function (xhr) {
                handleAjaxError(xhr, "#genre-status", "Unable to load movies for this genre.");
            });
    }

    $("#genre-select").on("change", function () {
        loadMoviesByGenre($(this).val(), 1);
    });

    // =========================================
    // MOVIE DETAILS
    // =========================================

    function showMovieDetails(movieId) {
        if (!hasCredential()) {
            showView("#details-view");
            showError("#details-status", credentialMessage());
            return;
        }

        state.returnView = state.currentView === "#details-view" ? state.returnView : state.currentView;
        showView("#details-view");
        showLoading("#details-status", "Loading movie details...");
        $("#movie-details").empty();

        apiRequest("/movie/" + movieId, { append_to_response: "credits" })
            .done(function (movie) {
                clearStatus("#details-status");

                const image = $("<img>", {
                    class: "details-poster",
                    src: posterUrl(movie.poster_path),
                    alt: "Poster for " + safeTitle(movie)
                }).on("error", function () {
                    $(this).attr("src", PLACEHOLDER_POSTER);
                });

                const copy = $("<div>").addClass("details-copy");
                $("<h3>").text(safeTitle(movie)).appendTo(copy);
                $("<p>").text(movie.tagline || "").appendTo(copy);

                const facts = $("<ul>").addClass("details-list");
                $("<li>").text("Release date: " + formatDate(movie.release_date)).appendTo(facts);
                $("<li>").text("Rating: " + formatRating(movie.vote_average)).appendTo(facts);
                $("<li>").text("Runtime: " + (movie.runtime ? movie.runtime + " minutes" : "Unavailable")).appendTo(facts);
                $("<li>").text("Genres: " + ((movie.genres || []).map(g => g.name).join(", ") || "Unavailable")).appendTo(facts);
                copy.append(facts);

                $("<h4>").text("Overview").appendTo(copy);
                $("<p>").text(movie.overview || "No overview is available.").appendTo(copy);

                const cast = movie.credits && movie.credits.cast ? movie.credits.cast.slice(0, 6) : [];
                $("<h4>").text("Featured Cast").appendTo(copy);
                const castList = $("<ul>").addClass("cast-list");
                if (cast.length) {
                    cast.forEach(person => {
                        $("<li>").text(person.name + (person.character ? " as " + person.character : "")).appendTo(castList);
                    });
                } else {
                    $("<li>").text("Cast information unavailable.").appendTo(castList);
                }
                copy.append(castList);

                const favoriteButton = $("<button>", {
                    type: "button",
                    class: "card-button secondary favorite-button",
                    text: isFavorite(movie.id) ? "Remove Favorite" : "Add to Favorites",
                    "data-id": movie.id,
                    "aria-pressed": isFavorite(movie.id) ? "true" : "false"
                }).data("movie", favoriteRecord(movie));
                copy.append(favoriteButton);

                $("#movie-details").append(image, copy);
                $("#details-heading").attr("tabindex", "-1").trigger("focus");
            })
            .fail(function (xhr) {
                handleAjaxError(xhr, "#details-status", "Unable to load movie details.");
            });
    }

    $(document).on("click", ".details-button", function () {
        showMovieDetails($(this).data("id"));
    });

    $("#back-button").on("click", function () {
        showView(state.returnView || "#home-view");
    });

    // =========================================
    // FAVORITE BUTTON EVENTS
    // =========================================

    $(document).on("click", ".favorite-button", function () {
        const movieId = Number($(this).data("id"));
        let movie = $(this).data("movie");

        if (!movie) {
            const candidates = ["popular", "search", "genre", "favorites"]
                .flatMap(key => state.lists[key] || []);
            movie = candidates.find(item => Number(item.id) === movieId);
        }

        if (!movie) return;

        if (isFavorite(movieId)) {
            removeFavorite(movieId);
        } else {
            addFavorite(movie);
        }
    });

    function displayFavorites() {
        state.lists.favorites = getFavorites();
        clearStatus("#favorites-status");
        renderMovies(state.lists.favorites, "#favorites-results", "favorites", true);
    }

    // =========================================
    // INITIAL PAGE LOAD
    // =========================================

    if (!hasCredential()) {
        setStatus("#global-status", credentialMessage(), "error");
    }

    loadGenres();
    loadPopularMovies(1);
});
