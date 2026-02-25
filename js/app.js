/**
 * app.js - UI Controller for Pool Route Valuation Tool
 * Depends on ValuationEngine from valuation.js (loaded first).
 */
(function () {
    'use strict';

    var state = {
        monthlyRevenue: null,
        ratings: {},
        customWeights: {},   // { metricId: tierLabel }
        result: null
    };

    // Initialize custom weights from metric defaults
    ValuationEngine.METRICS.forEach(function (m) {
        state.customWeights[m.id] = m.weightLabel;
    });

    document.addEventListener('DOMContentLoaded', init);

    function init() {
        renderMetricCards();
        setupRevenueInput();
        setupCalculateButton();
        updateCalculateButtonState();
    }

    // ---- Revenue Input ----

    function setupRevenueInput() {
        var input = document.getElementById('monthly-revenue');

        input.addEventListener('input', function () {
            var raw = this.value.replace(/[^\d]/g, '');
            if (raw.length > 9) raw = raw.slice(0, 9);

            state.monthlyRevenue = raw ? parseInt(raw, 10) : null;

            if (raw) {
                this.value = Number(raw).toLocaleString('en-US');
            }

            updateCalculateButtonState();

            if (state.result) {
                recalculate();
            }
        });
    }

    // ---- Metric Card Rendering ----

    function renderMetricCards() {
        var grid = document.getElementById('metrics-grid');

        ValuationEngine.METRICS.forEach(function (metric, index) {
            var card = document.createElement('div');
            card.className = 'metric-card';
            card.dataset.metricId = metric.id;

            card.innerHTML =
                '<div class="metric-card__header">' +
                    '<h3 class="metric-card__name">' +
                        '<span class="metric-card__number">' + (index + 1) + '</span>' +
                        metric.name +
                    '</h3>' +
                '</div>' +
                '<p class="metric-card__description">' + metric.description + '</p>' +
                '<div class="metric-card__guidance">' +
                    '<div class="guidance-item guidance-item--low"><span class="guidance-label">1</span> ' + metric.lowLabel + '</div>' +
                    '<div class="guidance-item guidance-item--high"><span class="guidance-label">10</span> ' + metric.highLabel + '</div>' +
                '</div>' +
                '<div class="rating-buttons" role="radiogroup" aria-label="' + metric.name + ' rating">' +
                    renderRatingButtons(metric.id) +
                '</div>' +
                '<div class="metric-card__footer">' +
                    '<span class="metric-card__selected" id="selected-' + metric.id + '">Not rated</span>' +
                '</div>' +
                '<div class="weight-selector" data-metric="' + metric.id + '">' +
                    '<span class="weight-selector__label">Importance:</span>' +
                    '<div class="weight-selector__buttons">' +
                        renderWeightButtons(metric.id, metric.weightLabel) +
                    '</div>' +
                '</div>';

            grid.appendChild(card);
        });

        grid.addEventListener('click', handleGridClick);
    }

    function renderRatingButtons(metricId) {
        var html = '';
        for (var i = 1; i <= 10; i++) {
            html += '<button class="rating-btn" ' +
                'data-metric="' + metricId + '" ' +
                'data-value="' + i + '" ' +
                'role="radio" ' +
                'aria-checked="false" ' +
                'aria-label="Rate ' + i + ' out of 10" ' +
                'type="button">' + i + '</button>';
        }
        return html;
    }

    function renderWeightButtons(metricId, defaultTier) {
        var html = '';
        ValuationEngine.WEIGHT_TIER_ORDER.forEach(function (tier) {
            var isSelected = (tier === defaultTier);
            var tierClass = 'weight-btn weight-btn--' + tier.toLowerCase().replace(/\s+/g, '-');
            if (isSelected) tierClass += ' weight-btn--active';
            html += '<button class="' + tierClass + '" ' +
                'data-metric="' + metricId + '" ' +
                'data-tier="' + tier + '" ' +
                'type="button">' +
                tier +
                '</button>';
        });
        return html;
    }

    // ---- Event Handling (single delegation) ----

    function handleGridClick(e) {
        var ratingBtn = e.target.closest('.rating-btn');
        if (ratingBtn) {
            handleRatingClick(ratingBtn);
            return;
        }

        var weightBtn = e.target.closest('.weight-btn');
        if (weightBtn) {
            handleWeightClick(weightBtn);
            return;
        }
    }

    function handleRatingClick(btn) {
        var metricId = btn.dataset.metric;
        var value = parseInt(btn.dataset.value, 10);

        state.ratings[metricId] = value;

        var card = btn.closest('.metric-card');
        var buttons = card.querySelectorAll('.rating-btn');
        buttons.forEach(function (b) {
            var bVal = parseInt(b.dataset.value, 10);
            b.classList.toggle('selected', bVal === value);
            b.classList.toggle('filled', bVal <= value);
            b.setAttribute('aria-checked', bVal === value ? 'true' : 'false');
        });

        var footer = document.getElementById('selected-' + metricId);
        footer.textContent = value + ' / 10';
        footer.className = 'metric-card__selected ' + getRatingClass(value);

        updateCalculateButtonState();

        if (state.result) {
            recalculate();
        }
    }

    function handleWeightClick(btn) {
        var metricId = btn.dataset.metric;
        var tier = btn.dataset.tier;

        state.customWeights[metricId] = tier;

        // Update active state on sibling buttons
        var selector = btn.closest('.weight-selector__buttons');
        selector.querySelectorAll('.weight-btn').forEach(function (b) {
            b.classList.toggle('weight-btn--active', b.dataset.tier === tier);
        });

        if (state.result) {
            recalculate();
        }
    }

    function getRatingClass(value) {
        if (value <= 3) return 'rating--low';
        if (value <= 6) return 'rating--medium';
        return 'rating--high';
    }

    // ---- Calculate Button ----

    function setupCalculateButton() {
        var btn = document.getElementById('calculate-btn');
        btn.addEventListener('click', handleCalculate);
    }

    function updateCalculateButtonState() {
        var btn = document.getElementById('calculate-btn');
        var help = document.getElementById('calculate-help');

        var hasRevenue = state.monthlyRevenue && state.monthlyRevenue > 0;
        var ratedCount = Object.keys(state.ratings).length;
        var allRated = ratedCount === ValuationEngine.METRICS.length;

        btn.disabled = !(hasRevenue && allRated);

        if (!hasRevenue && ratedCount === 0) {
            help.textContent = 'Enter revenue and rate all 12 metrics to continue';
        } else if (!hasRevenue) {
            help.textContent = 'Enter your monthly revenue above';
        } else if (!allRated) {
            var remaining = ValuationEngine.METRICS.length - ratedCount;
            help.textContent = remaining + ' metric' + (remaining !== 1 ? 's' : '') + ' remaining';
        } else {
            help.textContent = 'Ready to calculate';
            help.className = 'calculate-help calculate-help--ready';
        }
    }

    // ---- Calculation & Results ----

    function handleCalculate() {
        recalculate();

        var resultsSection = document.getElementById('results-section');
        setTimeout(function () {
            resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
    }

    function recalculate() {
        if (!state.monthlyRevenue || Object.keys(state.ratings).length < ValuationEngine.METRICS.length) {
            return;
        }

        state.result = ValuationEngine.calculate(state.monthlyRevenue, state.ratings, state.customWeights);
        renderResults(state.result);
    }

    function renderResults(result) {
        var section = document.getElementById('results-section');
        var content = document.getElementById('results-content');

        section.classList.remove('hidden');

        var range = ValuationEngine.MAX_MULTIPLE - ValuationEngine.MIN_MULTIPLE;
        var lowPct = ((result.lowMultiplier - ValuationEngine.MIN_MULTIPLE) / range) * 100;
        var highPct = ((result.highMultiplier - ValuationEngine.MIN_MULTIPLE) / range) * 100;
        var centerPct = ((result.centerMultiplier - ValuationEngine.MIN_MULTIPLE) / range) * 100;

        var breakdownRows = result.breakdown.map(function (item) {
            var weightPct = Math.round(item.weight * 100);
            return '<div class="breakdown__row">' +
                '<span class="breakdown__name">' + item.name + '</span>' +
                '<div class="breakdown__bar-wrap">' +
                    '<div class="breakdown__bar" style="width: ' + (item.rating * 10) + '%"></div>' +
                '</div>' +
                '<span class="breakdown__rating">' + item.rating + '/10</span>' +
                '<span class="breakdown__weight-badge breakdown__weight-badge--' + item.weightLabel.toLowerCase().replace(/\s+/g, '-') + '">' +
                    item.weightLabel + ' (' + weightPct + '%)' +
                '</span>' +
            '</div>';
        }).join('');

        content.innerHTML =
            '<div class="gauge">' +
                '<div class="gauge__labels">' +
                    '<span>6x</span>' +
                    '<span>12x</span>' +
                '</div>' +
                '<div class="gauge__track">' +
                    '<div class="gauge__fill" style="left: ' + lowPct + '%; width: ' + (highPct - lowPct) + '%"></div>' +
                    '<div class="gauge__center-marker" style="left: ' + centerPct + '%"></div>' +
                '</div>' +
                '<div class="gauge__range-labels">' +
                    '<span class="gauge__range-low" style="left: ' + lowPct + '%">' + result.lowMultiplier + 'x</span>' +
                    '<span class="gauge__range-high" style="left: ' + highPct + '%">' + result.highMultiplier + 'x</span>' +
                '</div>' +
            '</div>' +

            '<div class="valuation-summary">' +
                '<p class="valuation-summary__label">' +
                    'Based on <strong>' + formatCurrency(result.monthlyRevenue) + '/month</strong> in service revenue:' +
                '</p>' +
                '<div class="valuation-cards">' +
                    '<div class="valuation-card valuation-card--low">' +
                        '<span class="valuation-card__label">Low Estimate</span>' +
                        '<span class="valuation-card__amount">' + formatCurrency(result.lowValuation) + '</span>' +
                        '<span class="valuation-card__multiple">' + result.lowMultiplier + 'x monthly</span>' +
                    '</div>' +
                    '<div class="valuation-card__separator">&mdash;</div>' +
                    '<div class="valuation-card valuation-card--high">' +
                        '<span class="valuation-card__label">High Estimate</span>' +
                        '<span class="valuation-card__amount">' + formatCurrency(result.highValuation) + '</span>' +
                        '<span class="valuation-card__multiple">' + result.highMultiplier + 'x monthly</span>' +
                    '</div>' +
                '</div>' +
            '</div>' +

            '<div class="composite-score">' +
                '<div class="composite-score__circle">' +
                    '<span class="composite-score__value">' + result.compositeScore + '</span>' +
                    '<span class="composite-score__max">/ 10</span>' +
                '</div>' +
                '<span class="composite-score__label">Weighted Score</span>' +
            '</div>' +

            '<div class="breakdown">' +
                '<h3>Score Breakdown</h3>' +
                '<div class="breakdown__table">' +
                    breakdownRows +
                '</div>' +
            '</div>';
    }

    function formatCurrency(amount) {
        return '$' + amount.toLocaleString('en-US');
    }

})();
