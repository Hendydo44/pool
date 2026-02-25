/**
 * valuation.js - Pool Route Valuation Calculator
 * Pure calculation engine with no DOM dependencies.
 */
const ValuationEngine = (function () {

    const MIN_MULTIPLE = 6.0;
    const MAX_MULTIPLE = 12.0;
    const RANGE = MAX_MULTIPLE - MIN_MULTIPLE;
    const MIN_RATING = 1;
    const MAX_RATING = 10;

    const METRICS = [
        {
            id: 'service_pricing',
            name: 'Service Pricing',
            weight: 0.14,
            weightLabel: 'Critical',
            description: 'Whether cleaning and service prices are competitive or premium',
            lowLabel: 'Below market, raising prices may cause churn',
            highLabel: 'At or above market, customers accept premium pricing'
        },
        {
            id: 'route_density',
            name: 'Route Density',
            weight: 0.12,
            weightLabel: 'Critical',
            description: 'How geographically concentrated the stops are',
            lowLabel: 'Stops spread across 30+ mile radius',
            highLabel: 'Tight cluster within 5 mile radius'
        },
        {
            id: 'filter_cleans',
            name: 'Filter Cleans',
            weight: 0.11,
            weightLabel: 'High',
            description: 'How frequently filter cleanings are performed and included in service',
            lowLabel: 'Rarely performed, not part of regular service',
            highLabel: 'Regular filter cleans included, well-maintained filters'
        },
        {
            id: 'customer_retention',
            name: 'Customer Retention',
            weight: 0.10,
            weightLabel: 'High',
            description: 'Historical churn rate and average customer tenure',
            lowLabel: 'High churn, most customers under 1 year',
            highLabel: 'Very low churn, most customers 5+ years'
        },
        {
            id: 'owner_transition',
            name: 'Owner Transition',
            weight: 0.09,
            weightLabel: 'High',
            description: 'How smooth the ownership transition will be',
            lowLabel: 'Owner leaving immediately, no training',
            highLabel: 'Owner stays 180+ days, introduces all customers'
        },
        {
            id: 'employees',
            name: 'Employees Included',
            weight: 0.09,
            weightLabel: 'High',
            description: 'Whether trained employees are included and plan to stay',
            lowLabel: 'Owner-operated only, no employees',
            highLabel: 'Trained team fully committed to staying post-sale'
        },
        {
            id: 'commercial_mix',
            name: 'Residential vs Commercial Mix',
            weight: 0.08,
            weightLabel: 'Medium',
            description: 'How residential-focused the route is',
            lowLabel: 'Mostly commercial accounts, harder to service and retain',
            highLabel: 'Mostly residential, predictable and easy to manage'
        },
        {
            id: 'filter_charges',
            name: 'Filter Cleaning Charges',
            weight: 0.07,
            weightLabel: 'Medium',
            description: 'Whether filter cleanings are charged as a separate revenue stream',
            lowLabel: 'Included in base price, no extra charge',
            highLabel: 'Charged separately at $50\u2013100+ per cleaning'
        },
        {
            id: 'equipment_condition',
            name: 'Equipment Condition',
            weight: 0.06,
            weightLabel: 'Medium',
            description: 'Age and condition of included equipment and vehicles',
            lowLabel: 'Old/worn equipment needing major repairs',
            highLabel: 'Like-new, recently replaced or well-maintained'
        },
        {
            id: 'marketing_brand',
            name: 'Marketing & Brand Assets',
            weight: 0.05,
            weightLabel: 'Standard',
            description: 'Transfer of brand, website, phone number, and marketing materials',
            lowLabel: 'No brand assets, generic presence',
            highLabel: 'Strong local brand, website, phone number all transferring'
        },
        {
            id: 'contract_strength',
            name: 'Contract Strength',
            weight: 0.05,
            weightLabel: 'Standard',
            description: 'Percentage of customers under contract vs month-to-month',
            lowLabel: 'All month-to-month, no contracts',
            highLabel: '90%+ under annual or multi-year contracts'
        },
        {
            id: 'ancillary_services',
            name: 'Ancillary Services',
            weight: 0.04,
            weightLabel: 'Standard',
            description: 'Additional revenue from repairs, chemical delivery, equipment sales',
            lowLabel: 'Basic cleaning only, no add-on services',
            highLabel: 'Full-service: repairs, chemicals, equipment, remodels'
        }
    ];

    // Weight tiers: user picks a tier label, these map to raw weight values
    var WEIGHT_TIERS = {
        'Not Important': 1,
        'Standard':      2,
        'Medium':        3,
        'High':          4,
        'Critical':      5
    };

    var WEIGHT_TIER_ORDER = ['Not Important', 'Standard', 'Medium', 'High', 'Critical'];

    /**
     * Normalize custom weight tiers into weights that sum to 1.0.
     * @param {Object} customWeights - { metricId: tierLabel }
     * @returns {Object} { metricId: normalizedWeight }
     */
    function normalizeWeights(customWeights) {
        var rawTotal = 0;
        var rawMap = {};
        for (var i = 0; i < METRICS.length; i++) {
            var m = METRICS[i];
            var tier = customWeights && customWeights[m.id] ? customWeights[m.id] : m.weightLabel;
            var raw = WEIGHT_TIERS[tier] || WEIGHT_TIERS['Medium'];
            rawMap[m.id] = raw;
            rawTotal += raw;
        }
        var normalized = {};
        for (var id in rawMap) {
            normalized[id] = rawMap[id] / rawTotal;
        }
        return normalized;
    }

    function calculateCompositeScore(ratings, weights) {
        let score = 0;
        for (const metric of METRICS) {
            const rating = ratings[metric.id];
            if (rating === undefined || rating === null) {
                throw new Error('Missing rating for metric: ' + metric.id);
            }
            score += rating * weights[metric.id];
        }
        return score;
    }

    function calculateWeightedVariance(ratings, compositeScore, weights) {
        let variance = 0;
        for (const metric of METRICS) {
            const diff = ratings[metric.id] - compositeScore;
            variance += weights[metric.id] * (diff * diff);
        }
        return variance;
    }

    /**
     * Main calculation.
     * @param {number} monthlyRevenue
     * @param {Object} ratings - { metricId: 1-10 }
     * @param {Object} [customWeights] - { metricId: tierLabel } (optional)
     */
    function calculate(monthlyRevenue, ratings, customWeights) {
        var weights = normalizeWeights(customWeights);
        var compositeScore = calculateCompositeScore(ratings, weights);

        var normalizedPosition = (compositeScore - MIN_RATING) / (MAX_RATING - MIN_RATING);

        var centerMultiplier = MIN_MULTIPLE + (normalizedPosition * RANGE);

        var variance = calculateWeightedVariance(ratings, compositeScore, weights);
        var rawSpread = 0.5 + (Math.sqrt(variance) / MAX_RATING) * 1.5;
        var spreadFactor = Math.min(1.8, Math.max(0.4, rawSpread));

        var lowMultiplier = Math.max(MIN_MULTIPLE,
            Math.round((centerMultiplier - spreadFactor) * 10) / 10);
        var highMultiplier = Math.min(MAX_MULTIPLE,
            Math.round((centerMultiplier + spreadFactor) * 10) / 10);

        var lowValuation = Math.round(monthlyRevenue * lowMultiplier);
        var highValuation = Math.round(monthlyRevenue * highMultiplier);

        var breakdown = METRICS.map(function (metric) {
            var tierLabel = customWeights && customWeights[metric.id] ? customWeights[metric.id] : metric.weightLabel;
            return {
                id: metric.id,
                name: metric.name,
                rating: ratings[metric.id],
                weight: weights[metric.id],
                weightLabel: tierLabel,
                contribution: ratings[metric.id] * weights[metric.id]
            };
        });

        return {
            compositeScore: Math.round(compositeScore * 100) / 100,
            normalizedPosition: Math.round(normalizedPosition * 1000) / 1000,
            centerMultiplier: Math.round(centerMultiplier * 100) / 100,
            spreadFactor: Math.round(spreadFactor * 100) / 100,
            lowMultiplier: lowMultiplier,
            highMultiplier: highMultiplier,
            lowValuation: lowValuation,
            highValuation: highValuation,
            monthlyRevenue: monthlyRevenue,
            breakdown: breakdown
        };
    }

    return {
        METRICS: METRICS,
        MIN_MULTIPLE: MIN_MULTIPLE,
        MAX_MULTIPLE: MAX_MULTIPLE,
        WEIGHT_TIERS: WEIGHT_TIERS,
        WEIGHT_TIER_ORDER: WEIGHT_TIER_ORDER,
        calculate: calculate
    };

})();
