/**
 * DataInDP - common search script (autocomplete + popular region mapping)
 */
(function () {
  'use strict';

  const BASE_URL = window.BASE_URL || '';
  let searchData = []; // Cache JSON data in memory

  // ─────────────────────────────────────────────
  // 1. Initialization (JSON data load and event binding)
  // ─────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', async function () {
    const input = document.getElementById('searchInput');
    if (!input) return;

    // Preload data
    try {
      const response = await fetch(BASE_URL + '/static/counties_search_index.json');
      searchData = await response.json();
      
      setupPopularLinks(); // Rewrite popular region links to exact addresses
    } catch (err) {
      console.error('Failed to load search data:', err);
    }

    // Enter key event
    input.addEventListener('keypress', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        performSearch();
      }
    });

    // 🆕 Run autocomplete on every input
    input.addEventListener('input', function () {
      const query = this.value.trim().toLowerCase();
      const suggestionsBox = document.getElementById('searchSuggestions');
      
      if (!query) {
        suggestionsBox.style.display = 'none';
        return;
      }

      // Filter by county or state name (max 10)
      const matches = searchData.filter(item => 
        item.county.toLowerCase().includes(query) || 
        item.state.toLowerCase().includes(query)
      ).slice(0, 10);

      if (matches.length > 0) {
        suggestionsBox.innerHTML = matches.map(item => 
          `<div class="suggestion-item" data-slug="${item.slug}">
             <strong>${item.county}</strong>, ${item.state}
           </div>`
        ).join('');
        suggestionsBox.style.display = 'block';
      } else {
        suggestionsBox.style.display = 'none';
      }
    });

    // 🆕 Recommendation list click event (event delegation)
    document.getElementById('searchSuggestions').addEventListener('click', function(e) {
      const item = e.target.closest('.suggestion-item');
      if (item) {
        const slug = item.getAttribute('data-slug');
        window.location.href = BASE_URL + '/counties/' + slug + '.html';
      }
    });

    // 🆕 Close dropdown when clicking outside
    document.addEventListener('click', function(e) {
      const box = document.getElementById('searchSuggestions');
      if (box && !e.target.closest('.search-box')) {
        box.style.display = 'none';
      }
    });
  });

  // ─────────────────────────────────────────────
  // 2. Auto-map popular region links (prevent 404)
  // ─────────────────────────────────────────────
  function setupPopularLinks() {
    // Map city names to actual county names (Houston is in Harris County)
    const popularMap = {
      'pop-la': { county: 'los angeles', state: 'california' },
      'pop-houston': { county: 'harris', state: 'texas' },
      'pop-chicago': { county: 'cook', state: 'illinois' },
      'pop-phoenix': { county: 'maricopa', state: 'arizona' }
    };

    Object.keys(popularMap).forEach(id => {
      const target = popularMap[id];
      const el = document.getElementById(id);
      if (!el) return;

      // Find the exact slug from JSON data (the one containing both county and state names)
      const found = searchData.find(item => 
        item.county.toLowerCase().includes(target.county) && 
        item.state.toLowerCase().includes(target.state)
      );

      if (found) {
        el.href = BASE_URL + '/counties/' + found.slug + '.html';
      } else {
        console.warn(`Popular link not found: ${id}`);
        el.style.display = 'none'; // Hide the link if mapping fails
      }
    });
  }

  // ─────────────────────────────────────────────
  // 3. Perform search (Find button / Enter)
  // ─────────────────────────────────────────────
  function performSearch() {
    const input = document.getElementById('searchInput');
    if (!input) return;

    const query = input.value.trim().toLowerCase();
    if (!query) return;

    if (searchData.length === 0) {
      alert('Search data has not been loaded yet. Please try again shortly.');
      return;
    }

    const normalizedQuery = query.replace(/\s+/g, '-');
    let result = searchData.find(item => item.slug === normalizedQuery);

    if (!result) {
      result = searchData.find(item =>
        item.county.toLowerCase() === query ||
        item.county.toLowerCase().includes(query) ||
        item.state.toLowerCase().includes(query)
      );
    }

    if (result) {
      window.location.href = BASE_URL + '/counties/' + result.slug + '.html';
    } else {
      alert('Location not found.\nPlease enter the county name or state name exactly.');
    }
  }

  // ─────────────────────────────────────────────
  // 4. Find my location
  // ─────────────────────────────────────────────
  function useMyLocation() {
    const btn = document.getElementById('locationBtn');
    if (!btn) return;

    const originalText = btn.innerText;
    btn.innerText = '⏳ Finding location...';
    btn.style.pointerEvents = 'none';

    const restore = () => {
      btn.innerText = originalText;
      btn.style.pointerEvents = 'auto';
    };

    if (!navigator.geolocation) {
      alert('This browser does not support location services.');
      restore();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        try {
          const res = await fetch(
            'https://geocoding.geo.census.gov/geocoder/geographies/coordinates' +
            '?x=' + lon + '&y=' + lat +
            '&benchmark=Public_AR_Current&vintage=Current_Current&format=json'
          );
          if (!res.ok) throw new Error('Census API error: ' + res.status);
          const data = await res.json();

          const geos = data.result && data.result.geographies;
          if (geos && geos['Counties'] && geos['Counties'].length > 0) {
            const countyName = geos['Counties'][0].NAME.replace(/ County$/, '').trim();
            const stateName = geos['States'][0].NAME;
            const slug = (countyName + '-' + stateName)
              .toLowerCase()
              .replace(/\s+/g, '-')
              .replace(/[^a-z0-9-]/g, '');

            window.location.href = BASE_URL + '/counties/' + slug + '.html';
          } else {
            alert('Unable to convert the location to a county. Please use the search box.');
            restore();
          }
        } catch (err) {
          console.error('Geocoding error:', err);
          alert('An error occurred while retrieving location information.');
          restore();
        }
      },
      (error) => {
        console.warn('Geolocation error:', error);
        alert('Unable to retrieve location information. Please check browser permissions.');
        restore();
      },
      { timeout: 10000, maximumAge: 600000 }
    );
  }

  // Expose globally so it can be called from the onclick attribute
  window.performSearch = performSearch;
  window.useMyLocation = useMyLocation;
})();