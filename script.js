const tooltip = d3.select("#tooltip");

//loads movie data from CSV file
d3.csv("movies.csv").then(data => {

  data = data.map(d => {
    const genres = d.genres
      ? d.genres.split(";").map(g => g.trim()).filter(g => g !== "")
      : ["Unknown"];

    return {
      name: d.name,
      year: d.year,
      genres: genres,
      genre: genres[0],
      certificate: d.movie_rated ? d.movie_rated : "Unknown",
      rating: +d.rating,
      raters: +d.num_raters,
      reviews: +d.num_reviews
    };
  }).filter(d => !isNaN(d.rating) && !isNaN(d.raters));

  const years = [...new Set(data.map(d => d.year))].sort((a, b) => +a - +b);
  const genres = [...new Set(data.flatMap(d => d.genres))].sort();
  const certs = [...new Set(data.map(d => d.certificate))].sort();

  years.forEach(y => {
    d3.select("#yearFilter")
      .append("option")
      .attr("value", y)
      .text(y);
  });

  genres.forEach(g => {
    d3.select("#genreFilter")
      .append("option")
      .attr("value", g)
      .text(g);
  });

  certs.forEach(c => {
    d3.select("#certificateFilter")
      .append("option")
      .attr("value", c)
      .text(c);
  });

  d3.select("#searchInput").on("input", update);
  d3.select("#yearFilter").on("change", update);
  d3.select("#genreFilter").on("change", update);
  d3.select("#certificateFilter").on("change", update);

  d3.select("#resetButton").on("click", () => {
    d3.select("#searchInput").property("value", "");
    d3.select("#yearFilter").property("value", "All");
    d3.select("#genreFilter").property("value", "All");
    d3.select("#certificateFilter").property("value", "All");
    update();
  });

  update();

  //filters data based on selected values
  function update() {
    const search = d3.select("#searchInput").property("value").toLowerCase();
    const year = d3.select("#yearFilter").property("value");
    const genre = d3.select("#genreFilter").property("value");
    const cert = d3.select("#certificateFilter").property("value");

    const filtered = data.filter(d =>
      d.name.toLowerCase().includes(search) &&
      (year === "All" || d.year === year) &&
      (genre === "All" || d.genres.includes(genre)) &&
      (cert === "All" || d.certificate === cert)
    );

    updateStats(filtered);
    drawBar(filtered);
    drawScatter(filtered);
    drawYearChart(filtered);

    d3.select("#emptyMessage")
      .style("display", filtered.length === 0 ? "block" : "none");
  }

  //updates summary cards
  function updateStats(data) {
    const totalMovies = data.length;
    const avgRating = d3.mean(data, d => d.rating) || 0;
    const totalRaters = d3.sum(data, d => d.raters) || 0;

    const genreCounts = d3.rollups(
      data.flatMap(d => d.genres),
      v => v.length,
      d => d
    ).sort((a, b) => d3.descending(a[1], b[1]));

    d3.select("#totalMovies").text(totalMovies.toLocaleString());
    d3.select("#avgRating").text(avgRating.toFixed(2));
    d3.select("#totalRaters").text(formatNumber(totalRaters));
    d3.select("#topGenre").text(genreCounts.length ? genreCounts[0][0] : "-");
  }

  //draws bar chart for average rating by genre
  function drawBar(data) {
    const svg = d3.select("#barChart");
    svg.selectAll("*").remove();

    if (data.length === 0) return;

    const genreData = [];

    data.forEach(movie => {
      movie.genres.forEach(g => {
        genreData.push({
          genre: g,
          rating: movie.rating
        });
      });
    });

    const grouped = d3.rollups(
      genreData,
      v => d3.mean(v, d => d.rating),
      d => d.genre
    ).map(d => ({ genre: d[0], avg: d[1] }))
      .sort((a, b) => d3.descending(a.avg, b.avg))
      .slice(0, 10);

    const margin = { top: 25, right: 25, bottom: 95, left: 65 };
    const width = svg.node().clientWidth - margin.left - margin.right;
    const height = svg.node().clientHeight - margin.top - margin.bottom;

    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleBand()
      .domain(grouped.map(d => d.genre))
      .range([0, width])
      .padding(0.25);

    const y = d3.scaleLinear()
      .domain([0, 10])
      .range([height, 0]);

    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x))
      .selectAll("text")
      .attr("transform", "rotate(-35)")
      .style("text-anchor", "end");

    g.append("g")
      .call(d3.axisLeft(y).ticks(5));

    g.append("text")
      .attr("class", "axis-label")
      .attr("x", width / 2)
      .attr("y", height + 75)
      .attr("text-anchor", "middle")
      .text("Genre");

    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2)
      .attr("y", -45)
      .attr("text-anchor", "middle")
      .text("Average Rating");

    g.selectAll("rect")
      .data(grouped)
      .enter()
      .append("rect")
      .attr("x", d => x(d.genre))
      .attr("y", height)
      .attr("width", x.bandwidth())
      .attr("height", 0)
      .attr("rx", 7)
      .attr("fill", "#7b2cbf")
      .on("mouseover", (event, d) => {
        tooltip
          .style("display", "block")
          .html(`<strong>${d.genre}</strong><br>Average Rating: ${d.avg.toFixed(2)}`);
      })
      .on("mousemove", event => {
        tooltip
          .style("left", (event.pageX + 12) + "px")
          .style("top", (event.pageY + 12) + "px");
      })
      .on("mouseout", () => {
        tooltip.style("display", "none");
      })
      .transition()
      .duration(700)
      .attr("y", d => y(d.avg))
      .attr("height", d => height - y(d.avg));
  }

  //draws scatter plot for rating vs number of raters
  function drawScatter(data) {
    const svg = d3.select("#scatterPlot");
    svg.selectAll("*").remove();

    if (data.length === 0) return;

    const margin = { top: 25, right: 25, bottom: 65, left: 85 };
    const width = svg.node().clientWidth - margin.left - margin.right;
    const height = svg.node().clientHeight - margin.top - margin.bottom;

    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear()
      .domain([0, 10])
      .range([0, width]);

    const y = d3.scaleSqrt()
      .domain([0, d3.max(data, d => d.raters) || 1])
      .nice()
      .range([height, 0]);

    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(6));

    g.append("g")
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(".2s")));

    g.append("text")
      .attr("class", "axis-label")
      .attr("x", width / 2)
      .attr("y", height + 45)
      .attr("text-anchor", "middle")
      .text("Movie Rating");

    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2)
      .attr("y", -65)
      .attr("text-anchor", "middle")
      .text("Number of Raters");

    g.selectAll("circle")
      .data(data)
      .enter()
      .append("circle")
      .attr("cx", d => x(d.rating))
      .attr("cy", d => y(d.raters))
      .attr("r", 0)
      .attr("fill", "#1f77b4")
      .attr("opacity", 0.75)
      .attr("stroke", "white")
      .attr("stroke-width", 1)
      .on("mouseover", (event, d) => {
        d3.select(event.currentTarget)
          .attr("opacity", 1)
          .attr("stroke-width", 2);

        tooltip
          .style("display", "block")
          .html(`<strong>${d.name}</strong><br>Year: ${d.year}<br>Genre: ${d.genres.join(", ")}<br>Rating: ${d.rating}<br>Number of Raters: ${d.raters.toLocaleString()}`);
      })
      .on("mousemove", event => {
        tooltip
          .style("left", (event.pageX + 12) + "px")
          .style("top", (event.pageY + 12) + "px");
      })
      .on("mouseout", event => {
        d3.select(event.currentTarget)
          .attr("opacity", 0.75)
          .attr("stroke-width", 1);

        tooltip.style("display", "none");
      })
      .transition()
      .duration(700)
      .attr("r", 5);
  }

  //draws line chart for average rating by year
  function drawYearChart(data) {
    const svg = d3.select("#yearChart");
    svg.selectAll("*").remove();

    if (data.length === 0) return;

    const grouped = d3.rollups(
      data,
      v => d3.mean(v, d => d.rating),
      d => +d.year
    ).map(d => ({ year: d[0], avg: d[1] }))
      .filter(d => !isNaN(d.year))
      .sort((a, b) => d3.ascending(a.year, b.year));

    if (grouped.length === 0) return;

    const margin = { top: 25, right: 25, bottom: 65, left: 65 };
    const width = svg.node().clientWidth - margin.left - margin.right;
    const height = svg.node().clientHeight - margin.top - margin.bottom;

    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear()
      .domain(d3.extent(grouped, d => d.year))
      .range([0, width]);

    const y = d3.scaleLinear()
      .domain([0, 10])
      .range([height, 0]);

    const line = d3.line()
      .x(d => x(d.year))
      .y(d => y(d.avg))
      .curve(d3.curveMonotoneX);

    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")));

    g.append("g")
      .call(d3.axisLeft(y).ticks(5));

    g.append("text")
      .attr("class", "axis-label")
      .attr("x", width / 2)
      .attr("y", height + 45)
      .attr("text-anchor", "middle")
      .text("Release Year");

    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2)
      .attr("y", -45)
      .attr("text-anchor", "middle")
      .text("Average Rating");

    g.append("path")
      .datum(grouped)
      .attr("fill", "none")
      .attr("stroke", "#0f766e")
      .attr("stroke-width", 4)
      .attr("d", line);

    g.selectAll("circle")
      .data(grouped)
      .enter()
      .append("circle")
      .attr("cx", d => x(d.year))
      .attr("cy", d => y(d.avg))
      .attr("r", 5)
      .attr("fill", "#0f766e")
      .attr("stroke", "white")
      .attr("stroke-width", 2)
      .on("mouseover", (event, d) => {
        tooltip
          .style("display", "block")
          .html(`<strong>${d.year}</strong><br>Average Rating: ${d.avg.toFixed(2)}`);
      })
      .on("mousemove", event => {
        tooltip
          .style("left", (event.pageX + 12) + "px")
          .style("top", (event.pageY + 12) + "px");
      })
      .on("mouseout", () => {
        tooltip.style("display", "none");
      });
  }

  //formats large numbers in summary cards
  function formatNumber(value) {
    if (value >= 1000000) {
      return (value / 1000000).toFixed(1) + "M";
    }

    if (value >= 1000) {
      return (value / 1000).toFixed(1) + "K";
    }

    return value.toLocaleString();
  }

}).catch(error => {
  console.error("CSV load error:", error);
});


























