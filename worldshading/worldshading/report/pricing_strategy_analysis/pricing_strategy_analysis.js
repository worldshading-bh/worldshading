/* global frappe, __, flt, format_currency */

function is_pricing_strategy_highlighted_filter(fieldname) {
	return fieldname === "pricing_group";
}

function apply_pricing_strategy_filter_labels(report) {
	var page_form = report.page.main.find(".page-form");
	page_form.addClass("pricing-strategy-filter-form");
	(report.filters || []).forEach(function (filter) {
		var field = filter.df || {};
		var wrapper = $(filter.wrapper);
		if (!field.fieldname || !wrapper.length ||
			wrapper.children(".pricing-strategy-filter-label").length) {
			return;
		}
		wrapper.addClass("pricing-strategy-filter-control");
		if (is_pricing_strategy_highlighted_filter(field.fieldname)) {
			wrapper.addClass("pricing-strategy-highlighted-filter");
		}
		var label = $("<label class='pricing-strategy-filter-label'></label>");
		if (field.fieldtype === "Check") {
			label.addClass("pricing-strategy-filter-label-spacer")
				.attr("aria-hidden", "true").html("&nbsp;");
		} else {
			label.text(__(field.label || field.fieldname));
			field.placeholder = "";
			wrapper.find("input").attr("placeholder", "");
		}
		wrapper.prepend(label);
	});
	if (!document.getElementById("pricing-strategy-filter-label-style")) {
		$("<style id='pricing-strategy-filter-label-style'>" +
			".pricing-strategy-filter-form{padding-top:4px;}" +
			".pricing-strategy-filter-form .pricing-strategy-filter-control{" +
				"box-sizing:border-box;height:50px;min-height:50px;" +
				"margin-top:0 !important;margin-bottom:0 !important;" +
				"padding-top:0 !important;padding-bottom:0 !important;}" +
			".pricing-strategy-filter-form .pricing-strategy-filter-control>.form-group{" +
				"margin-top:0 !important;margin-bottom:0 !important;}" +
			".pricing-strategy-filter-form .pricing-strategy-filter-control .checkbox{" +
				"margin-top:1px;margin-bottom:0;}" +
			".pricing-strategy-filter-form .pricing-strategy-filter-label{" +
				"display:block;height:13px;margin:0;overflow:hidden;color:#7c8793;font-size:10px;" +
				"font-weight:600;line-height:13px;text-overflow:ellipsis;white-space:nowrap;}" +
			".pricing-strategy-filter-form .pricing-strategy-filter-label-spacer{visibility:hidden;}" +
			".pricing-strategy-filter-form .pricing-strategy-highlighted-filter .form-control{" +
				"background:#fffdf4 !important;}" +
			"</style>").appendTo("head");
	}
}

var pricing_strategy_controlled_fields = [
	"regular_price_list", "regular_markup", "b2b_price_list", "b2b_markup",
	"indirect_expense_account", "vat_percent",
	"exclude_expense_from_pricing", "show_pricing_rule_strategy", "pricing_tiers_json"
];

function apply_prepared_pricing_strategy_filters(report, filters) {
	report.pricing_strategy_restoring_prepared_filters = true;
	try {
		(report.filters || []).forEach(function (field) {
			var fieldname = field.df.fieldname;
			if (Object.prototype.hasOwnProperty.call(filters || {}, fieldname)) {
				field.set_input(filters[fieldname]);
			}
		});
	} finally {
		report.pricing_strategy_restoring_prepared_filters = false;
	}
}

function clear_purchase_receipt_item_scope_filters(report) {
	if (!report || report.pricing_strategy_restoring_prepared_filters ||
		!report.get_filter_value("purchase_receipt")) {
		return;
	}
	report.set_filter_value({
		"item": "",
		"item_group": "",
		"pricing_group": "",
		"brand": "",
		"stock_uom": ""
	});
}

function validate_purchase_receipt_filter(report) {
	clear_purchase_receipt_item_scope_filters(report);
	if (!report || report.pricing_strategy_restoring_prepared_filters) {
		return;
	}
	var purchase_receipt = report.get_filter_value("purchase_receipt");
	if (!purchase_receipt) {
		return;
	}
	frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.get_purchase_receipt_pricing_eligibility",
		args: {
			purchase_receipt: purchase_receipt,
			company: report.get_filter_value("company")
		},
		callback: function (response) {
			var result = response.message || {};
			if (result.eligible) {
				return;
			}
			frappe.msgprint({
				title: __("Purchase Receipt Not Eligible"),
				indicator: "orange",
				message: __(result.message ||
					"This Purchase Receipt has no active stock Items for pricing analysis.")
			});
			report.set_filter_value({purchase_receipt: ""});
		}
	});
}

function restore_prepared_pricing_strategy_filters(report) {
	var query_params = report.get_query_params ? report.get_query_params() : {};
	var prepared_report_name = query_params.prepared_report_name;
	if (!prepared_report_name) {
		return Promise.resolve();
	}
	return frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.get_prepared_pricing_strategy_filters",
		args: {prepared_report_name: prepared_report_name}
	}).then(function (response) {
		apply_prepared_pricing_strategy_filters(report, response.message || {});
		render_uploaded_item_selection(report);
	});
}

function load_pricing_strategy_settings(report) {
	if (report.pricing_strategy_restoring_prepared_filters) {
		return;
	}
	var strategy_name = report.get_filter_value("pricing_strategy");
	if (!strategy_name) {
		return;
	}
	if (report.raw_data && report.raw_data.doc && report.raw_data.doc.name) {
		return;
	}
	frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.get_pricing_strategy_settings",
		freeze: true,
		freeze_message: __("Loading Pricing Strategy..."),
		args: {
			pricing_strategy: strategy_name,
			company: report.get_filter_value("company")
		},
		callback: function (response) {
			var settings = response.message || {};
			var values = {};
			pricing_strategy_controlled_fields.forEach(function (fieldname) {
				if (report.get_filter(fieldname) &&
					Object.prototype.hasOwnProperty.call(settings, fieldname)) {
					values[fieldname] = settings[fieldname];
				}
			});
			report.set_filter_value(values);
		}
	});
}

function load_pricing_group_configuration(report) {
	if (!report || report.pricing_strategy_restoring_prepared_filters) {
		return;
	}
	var pricing_group = report.get_filter_value("pricing_group");
	if (!pricing_group) {
		return;
	}
	frappe.call({
		method: "worldshading.worldshading.doctype.pricing_group.pricing_group." +
			"get_pricing_group_configuration",
		args: {pricing_group: pricing_group},
		freeze: true,
		freeze_message: __("Loading Pricing Group..."),
		callback: function (response) {
			var configuration = response.message || {};
			report.pricing_group_applying_configuration = true;
			try {
				report.set_filter_value({
					company: configuration.company,
					item_group: configuration.item_group,
					pricing_strategy: configuration.pricing_strategy,
					purchase_receipt: ""
				});
			} finally {
				report.pricing_group_applying_configuration = false;
			}
			load_pricing_strategy_settings(report);
		}
	});
}

function get_pricing_strategy_header_tooltip(fieldname) {
	var tooltips = {
		"available_qty": "Current stock quantity for the selected warehouse, or across all warehouses when no warehouse is selected.",
		"selected_base_cost": "Base cost used to calculate the recommended prices. Hover a value to see the strategy cost basis.",
		"expense_per_unit": "Allocated indirect expense for one sold unit during the selected period.",
		"expense_source": "The COGS or Base Cost basis used to allocate indirect expense to this item.",
		"fully_loaded_cost": "Selected base cost plus allocated expense per unit.",
		"sales_qty": "Quantity sold during the selected period, including packed items.",
		"last_sold_rate": "Net selling rate from the latest sale in the selected period.",
		"weighted_average_sold_rate": "Average historical net selling rate weighted by quantity sold.",
		"current_normal_price": "Current Item Price in the Regular Price List.",
		"current_b2b_price": "Current Item Price in the B2B Price List.",
		"change_from_current_normal": "Amount to increase or reduce the current Regular Item Price.",
		"change_from_current_normal_percent": "Percentage change from the current Regular Item Price to the recommended price.",
		"suggested_action": "Suggested action based on the difference between current and recommended Regular prices.",
		"b2b_discount_percent": "How much lower this price is than its reference price.",
		"warnings": "Checks that may require attention before updating prices.",
		"average_actual_markup_percent": "Simple average of the Actual Markup % for Regular, B2B and all quantity prices.",
		"average_gross_margin_percent": "Simple average of the Gross Margin % for Regular, B2B and all quantity prices.",
		"average_discount_percent": "Simple average of the B2B and quantity-price discounts.",
		"sales_contribution_percent": "This Item's Sales Qty as a percentage of the total Sales Qty of its Pricing Group. Group members total 100%.",
		"pricing_group_status": "Whether every active Item in the Pricing Group can be updated together.",
		"group_recommended_regular_net": "Shared Regular price: the highest valid Regular recommendation in this Pricing Group.",
		"group_recommended_b2b_net": "Shared B2B price: the highest valid B2B recommendation in this Pricing Group."
	};
	if (tooltips[fieldname]) {
		return __(tooltips[fieldname]);
	}
	if (/^(recommended_regular|recommended_b2b|tier_\d+)_net$/.test(fieldname)) {
		return __("Recommended selling price before VAT, after commercial rounding.");
	}
	if (/^(recommended_regular|recommended_b2b|tier_\d+)_gross$/.test(fieldname)) {
		return __("Recommended customer price including VAT and commercial rounding.");
	}
	if (/^(recommended_regular|recommended_b2b|tier_\d+)_actual_markup_percent$/.test(fieldname)) {
		return __("Profit added on top of the item cost. Formula: (Net Price - Cost) / Cost.");
	}
	if (/^(recommended_regular|recommended_b2b|tier_\d+)_gross_margin_percent$/.test(fieldname)) {
		return __("The part of the net selling price that remains as profit after covering the item cost. Formula: (Net Price - Cost) / Net Price.");
	}
	if (/^tier_\d+_discount_percent$/.test(fieldname)) {
		return __("How much lower this price is than its reference price.");
	}
	return "";
}

function get_pricing_group_status_tooltip(data) {
	var messages = {
		"Ready": "All active group Items are present and have valid recommendations.",
		"Different Current Prices": "Group Items currently have different prices and can be aligned to one shared price.",
		"Incomplete Group": "One or more active group Items are missing from this Prepared Report.",
		"Missing Cost": "One or more group Items cannot produce every required recommended price.",
		"Disabled Group": "This Pricing Group is disabled and cannot be updated."
	};
	return __((data && messages[data.pricing_group_status]) || "");
}

function get_pricing_group_summary_tooltip(fieldname, data) {
	if (!data || !data.is_pricing_group_summary) {
		return "";
	}
	var item = data.group_reference_item_code || "";
	var explanation;
	if (data.group_selection_reason === "No Sales - Highest Price") {
		explanation = __("Shared group price follows {0} because the group has no sales and this Item has the highest recommended Regular price.", [item]);
	} else {
		explanation = __("Shared group price follows {0} because it has the highest Sales Qty among Items with valid pricing. Sales Qty: {1}; group contribution: {2}%.", [
			item, String(data.group_reference_sales_qty || 0),
			String(data.group_reference_sales_contribution_percent || 0)
		]);
	}
	var price_explanation = get_recommended_price_tooltip(fieldname, data);
	return price_explanation ? price_explanation + "\n" + explanation : explanation;
}

function get_pricing_group_reference_row_indexes(rows) {
	var indexes = [];
	(rows || []).forEach(function (row, index) {
		if (row && row.pricing_group && row.is_pricing_group_reference &&
				!row.is_pricing_group_summary) {
			indexes.push(index);
		}
	});
	return indexes;
}

function should_blank_pricing_group_summary_field(fieldname, data) {
	if (!data || !data.is_pricing_group_summary) {
		return false;
	}
	return ["item_name", "pricing_group", "selected_base_cost",
		"recommended_regular_net", "recommended_b2b_net"].indexOf(fieldname) === -1 &&
		!/^tier_\d+_net$/.test(fieldname || "");
}

function get_pricing_strategy_sticky_column_config() {
	return [
		{index: 0, offset_variable: null, fallback_width: 50},
		{index: 1, offset_variable: "--psa-row-index-width", fallback_width: 130}
	];
}

function get_pricing_group_summary_label(fieldname, data) {
	return data && data.is_pricing_group_summary && fieldname === "item_code" ?
		(data.group_summary_label || "Group Strategy Price") : "";
}

function get_base_cost_tooltip(data) {
	if (!data || data.selected_base_cost === null || data.selected_base_cost === undefined) {
		return "";
	}
	return __("Cost basis") + ": " + __(data.cost_source_detail || "Unavailable") +
		". " + __("Base cost") + ": " + format_currency(data.selected_base_cost);
}

function get_recommended_price_tooltip(fieldname, data) {
	var current_fields = {
		"current_normal_price": {
			gross: "current_normal_gross",
			explanation: "Current Item Price in the Regular Price List."
		},
		"current_b2b_price": {
			gross: "current_b2b_gross",
			explanation: "Current Item Price in the B2B Price List."
		}
	};
	if (current_fields[fieldname] && data) {
		var current_gross = data[current_fields[fieldname].gross];
		var current_explanation = current_fields[fieldname].explanation;
		if (fieldname === "current_normal_price" &&
			is_current_regular_anchor_basis(data.price_calculation_basis)) {
			current_explanation = "Calculation anchor: B2B and tier prices are derived from this Current Regular Price.";
		}
		return current_gross === null || current_gross === undefined ? "" :
			__("Price including VAT") + ": " + format_currency(current_gross) + "\n" +
			__(current_explanation);
	}
	var match = (fieldname || "").match(/^(recommended_regular|recommended_b2b|tier_\d+)_net$/);
	if (!match || !data) {
		return "";
	}
	var gross_value = data[match[1] + "_gross"];
	if (gross_value === null || gross_value === undefined) {
		return "";
	}
	var lines = [__("Price including VAT") + ": " + format_currency(gross_value)];
	if (data.price_calculation_basis === "Current Regular Price") {
		var target_markup = match[1] === "recommended_regular"
			? data.regular_strategy_markup
			: (match[1] === "recommended_b2b"
				? data.b2b_strategy_markup
				: data[match[1] + "_strategy_markup"]);
		if (data.current_normal_price !== null && data.current_normal_price !== undefined &&
			data.regular_strategy_markup !== null && data.regular_strategy_markup !== undefined &&
			target_markup !== null && target_markup !== undefined) {
			lines.push(__(
				"Calculated from Current Regular Price {0} using Regular Markup {1}% and Target Markup {2}%.",
				[format_currency(data.current_normal_price), data.regular_strategy_markup, target_markup]
			));
		}
	}
	return lines.join("\n");
}

function get_pricing_strategy_simple_view_fields(columns) {
	return (columns || []).map(function (column) {
		return column.fieldname || "";
	}).filter(function (fieldname) {
		return ["item_code", "pricing_group", "stock_uom",
			"selected_base_cost", "expense_per_unit", "fully_loaded_cost",
			"sales_contribution_percent", "current_normal_price",
			"recommended_regular_net", "current_b2b_price",
			"recommended_b2b_net"].indexOf(fieldname) !== -1 ||
			/^tier_\d+_net$/.test(fieldname);
	});
}

function apply_pricing_strategy_simple_view(datatable, enabled) {
	var wrapper = datatable && datatable.wrapper;
	if (!wrapper) {
		return;
	}
	var report_columns = (frappe.query_report && frappe.query_report.columns) || [];
	var visible_fields = get_pricing_strategy_simple_view_fields(report_columns);
	var hidden_rules = [];
	$(wrapper).find(".dt-row-header .dt-cell").each(function (index) {
		var report_column = report_columns[index - 1] || {};
		var fieldname = report_column.fieldname || "";
		var column_class = (this.className.match(/dt-cell--col-\d+/) || [])[0];
		if (fieldname && column_class && visible_fields.indexOf(fieldname) === -1) {
			hidden_rules.push(
				".pricing-strategy-simple-view ." + column_class +
				"{display:none !important;}"
			);
		}
	});
	var style = $("#pricing-strategy-simple-view-style");
	if (!style.length) {
		style = $("<style id='pricing-strategy-simple-view-style'></style>").appendTo("head");
	}
	style.text(hidden_rules.join(""));
	$(wrapper).toggleClass("pricing-strategy-simple-view", Boolean(enabled));
}

function is_pricing_strategy_key_price_field(fieldname) {
	return fieldname === "recommended_regular_net" ||
		fieldname === "recommended_b2b_net" || /^tier_\d+_net$/.test(fieldname || "");
}

function is_current_regular_anchor_basis(price_calculation_basis) {
	return price_calculation_basis === "Current Regular Price";
}

function get_price_calculation_anchor_field(price_calculation_basis) {
	return is_current_regular_anchor_basis(price_calculation_basis)
		? "current_normal_price" : "selected_base_cost";
}

function apply_pricing_strategy_column_colors(datatable) {
	var wrapper = datatable && datatable.wrapper;
	if (!wrapper) {
		return;
	}

	$(wrapper).addClass("pricing-strategy-result-columns");
	var price_calculation_basis = (
		frappe.query_report && frappe.query_report.get_filter_value
			? frappe.query_report.get_filter_value("price_calculation_basis") : ""
	);
	var current_regular_anchor = is_current_regular_anchor_basis(price_calculation_basis);
	var anchor_field = get_price_calculation_anchor_field(price_calculation_basis);
	$(wrapper).toggleClass(
		"pricing-strategy-current-regular-anchor", current_regular_anchor
	);
	$(wrapper).toggleClass(
		"pricing-strategy-cost-based-anchor", !current_regular_anchor
	);
	var regular_fields = [
		"recommended_regular_net", "recommended_regular_gross_margin_percent",
		"change_from_current_normal_percent"
	];
	var b2b_fields = [
		"recommended_b2b_net", "recommended_b2b_gross_margin_percent",
		"b2b_discount_percent"
	];
	var tier_colors = ["#f3e8ff", "#fff7d6", "#ffeade", "#e1f7f5"];
	var utility_field_colors = {
		"fully_loaded_cost": "#fff7e6",
		"warnings": "#fff0f0",
		"group_recommended_regular_net": "#dff4e2",
		"group_recommended_b2b_net": "#dfeeff",
		"average_actual_markup_percent": "#ffdede",
		"average_gross_margin_percent": "#ffdede",
		"average_discount_percent": "#ffdede"
	};
	var report_columns = (frappe.query_report && frappe.query_report.columns) || [];
	var column_rules = [];

	$(wrapper).find(".dt-row-header .dt-cell").each(function (index) {
		var report_column = report_columns[index - 1] || {};
		var fieldname = report_column.fieldname || "";
		var tooltip = get_pricing_strategy_header_tooltip(fieldname);
		if (tooltip) {
			$(this).attr("title", tooltip);
		}
		var background_color = utility_field_colors[fieldname];
		if (fieldname === anchor_field) {
			background_color = "#fff2b2";
		} else if (regular_fields.indexOf(fieldname) !== -1) {
			background_color = "#e8f5e9";
		} else if (b2b_fields.indexOf(fieldname) !== -1) {
			background_color = "#eaf4ff";
		} else if (/^group_tier_\d+_net$/.test(fieldname)) {
			background_color = "#e7f0e9";
		} else {
			var tier_match = fieldname.match(/^tier_(\d+)_/);
			if (tier_match) {
				background_color = tier_colors[(Number(tier_match[1]) - 1) % tier_colors.length];
			}
		}
		var column_class = (this.className.match(/dt-cell--col-\d+/) || [])[0];
		if (is_pricing_strategy_key_price_field(fieldname)) {
			$(this).addClass("pricing-strategy-key-price-header");
		}
		if (fieldname === anchor_field) {
			$(this).addClass("pricing-strategy-calculation-anchor-header");
		}
		if (background_color && column_class) {
			column_rules.push(
				".pricing-strategy-result-columns ." + column_class +
				"{background:" + background_color + " !important;}"
			);
		}
	});

	var style = $("#pricing-strategy-result-column-style");
	if (!style.length) {
		style = $("<style id='pricing-strategy-result-column-style'></style>").appendTo("head");
	}
	style.text(column_rules.join("") +
		".pricing-strategy-result-columns .dt-row-header " +
		".pricing-strategy-key-price-header .dt-cell__content{" +
		"font-weight:700 !important;color:#000 !important;}" +
		".pricing-strategy-current-regular-anchor .dt-row-header " +
		".pricing-strategy-calculation-anchor-header .dt-cell__content," +
		".pricing-strategy-cost-based-anchor .dt-row-header " +
		".pricing-strategy-calculation-anchor-header .dt-cell__content{" +
		"font-weight:700 !important;color:#000 !important;}");
}

function apply_pricing_strategy_sticky_columns(datatable) {
	var wrapper = datatable && datatable.wrapper;
	if (!wrapper || !datatable.bodyScrollable) {
		return;
	}
	$(wrapper).addClass("pricing-strategy-sticky-columns");
	var sticky_selector = ".dt-cell--col-0,.dt-cell--col-1";
	var empty_layout_frame = null;
	var get_column_width = function (column_index, fallback_width) {
		var cell = $(wrapper).find(
			".dt-row-header .dt-cell--col-" + column_index
		)[0];
		return cell ? cell.getBoundingClientRect().width : fallback_width;
	};
	var update_sticky_offsets = function () {
		wrapper.style.setProperty("--psa-row-index-width", get_column_width(0, 50) + "px");
	};
	var update_sticky_header = function () {
		var scroll_left = datatable.bodyScrollable.scrollLeft;
		$(wrapper).find(".dt-header " + sticky_selector.replace(/,/g, ",.dt-header "))
			.addClass("pricing-strategy-sticky-header-cell")
			.css("transform", "translateX(" + scroll_left + "px)");
		$(wrapper).find(".dt-footer " + sticky_selector.replace(/,/g, ",.dt-footer "))
			.addClass("pricing-strategy-sticky-footer-cell")
			.css("transform", "translateX(" + scroll_left + "px)");
	};
	var refresh_empty_layout = function () {
		var no_data = $(datatable.bodyScrollable).find(".dt-scrollable__no-data");
		if (!no_data.length) {
			return;
		}
		var header_row = $(datatable.header).find(".dt-row-header")[0];
		if (header_row) {
			var header_width = Math.max(
				header_row.scrollWidth || 0,
				header_row.getBoundingClientRect().width || 0
			);
			if (header_width) {
				no_data.css({"width": header_width + "px", "min-width": header_width + "px"});
			}
		}
		if (datatable.bodyRenderer && datatable.bodyRenderer.visibleRows &&
				datatable.bodyRenderer.visibleRows.length === 0) {
			datatable.bodyRenderer.renderFooter();
		}
		var maximum_scroll = Math.max(
			0, datatable.bodyScrollable.scrollWidth - datatable.bodyScrollable.clientWidth
		);
		datatable.bodyScrollable.scrollLeft = Math.min(
			datatable.pricing_strategy_last_scroll_left || 0, maximum_scroll
		);
		update_sticky_header();
	};
	update_sticky_offsets();
	if (datatable.pricing_strategy_sticky_observer) {
		datatable.pricing_strategy_sticky_observer.disconnect();
	}
	if (window.MutationObserver) {
		datatable.pricing_strategy_sticky_observer = new MutationObserver(function () {
			if (empty_layout_frame !== null) {
				return;
			}
			empty_layout_frame = window.requestAnimationFrame(function () {
				empty_layout_frame = null;
				refresh_empty_layout();
				update_sticky_header();
			});
		});
		datatable.pricing_strategy_sticky_observer.observe(
			datatable.bodyScrollable, {childList: true, subtree: true}
		);
	}
	if (datatable.pricing_strategy_last_scroll_left === undefined) {
		datatable.pricing_strategy_last_scroll_left = datatable.bodyScrollable.scrollLeft;
	}
	$(datatable.bodyScrollable)
		.off("scroll.pricing_strategy_sticky_columns")
		.on("scroll.pricing_strategy_sticky_columns", function () {
			var no_data = $(datatable.bodyScrollable).find(".dt-scrollable__no-data");
			if (!no_data.length ||
					datatable.bodyScrollable.scrollWidth > datatable.bodyScrollable.clientWidth) {
				datatable.pricing_strategy_last_scroll_left = datatable.bodyScrollable.scrollLeft;
			}
			window.requestAnimationFrame(update_sticky_header);
		});
	var resizing_column = false;
	$(datatable.header)
		.off("mousedown.pricing_strategy_sticky_resize")
		.on("mousedown.pricing_strategy_sticky_resize", ".dt-cell__resize-handle", function () {
			resizing_column = true;
		});
	$(document.body)
		.off("mouseup.pricing_strategy_sticky_resize")
		.on("mouseup.pricing_strategy_sticky_resize", function () {
			if (!resizing_column) {
				return;
			}
			resizing_column = false;
			window.requestAnimationFrame(function () {
				update_sticky_offsets();
				refresh_empty_layout();
				update_sticky_header();
			});
		});
	$(datatable.header)
		.off("dblclick.pricing_strategy_sticky_resize")
		.on("dblclick.pricing_strategy_sticky_resize", ".dt-cell__resize-handle", function () {
			setTimeout(function () {
				update_sticky_offsets();
				refresh_empty_layout();
				update_sticky_header();
			}, 0);
		});
	datatable.pricing_strategy_refresh_sticky_columns = function () {
		window.requestAnimationFrame(function () {
			update_sticky_offsets();
			refresh_empty_layout();
			update_sticky_header();
		});
	};
	if (!datatable.pricing_strategy_sticky_events_bound) {
		datatable.pricing_strategy_sticky_events_bound = true;
		["onSortColumn", "onSwitchColumn", "onRemoveColumn"].forEach(function (event_name) {
			datatable.on(event_name, function () {
				if (datatable.pricing_strategy_refresh_sticky_columns) {
					datatable.pricing_strategy_refresh_sticky_columns();
				}
			});
		});
	}
	if (datatable.columnmanager && datatable.columnmanager.sortable) {
		datatable.columnmanager.sortable.option("disabled", true);
	}
	if (!document.getElementById("pricing-strategy-sticky-columns-style")) {
		$("<style id='pricing-strategy-sticky-columns-style'>" +
			".pricing-strategy-sticky-columns .dt-cell--col-0{" +
				"position:sticky;left:0;z-index:3;background:#fff;" +
				"width:var(--psa-row-index-width);min-width:var(--psa-row-index-width);" +
				"max-width:var(--psa-row-index-width);flex:0 0 var(--psa-row-index-width);}" +
			".pricing-strategy-sticky-columns .dt-cell--col-1{" +
				"position:sticky;left:var(--psa-row-index-width);z-index:3;background:#fff;" +
				"box-shadow:2px 0 2px rgba(0,0,0,.08);}" +
			".pricing-strategy-sticky-columns .dt-row-header .dt-cell--col-0," +
			".pricing-strategy-sticky-columns .dt-row-header .dt-cell--col-1," +
			".pricing-strategy-sticky-columns .dt-row-filter .dt-cell--col-0," +
			".pricing-strategy-sticky-columns .dt-row-filter .dt-cell--col-1{" +
				"position:relative;left:auto;z-index:30!important;background:#f7fafc!important;}" +
			".pricing-strategy-sticky-columns .pricing-strategy-sticky-header-cell{" +
				"z-index:30!important;background:#f7fafc!important;isolation:isolate;}" +
			".pricing-strategy-sticky-columns .pricing-strategy-sticky-header-cell .dt-cell__content{" +
				"position:relative;z-index:1;background:#f7fafc;}" +
			".pricing-strategy-sticky-columns .pricing-strategy-sticky-footer-cell{" +
				"position:relative;left:auto;z-index:30!important;background:#f7fafc!important;}" +
			".pricing-strategy-sticky-columns .dt-dropdown__list{z-index:60!important;}" +
			"</style>").appendTo("head");
	}
	update_sticky_header();
	refresh_empty_layout();
}

function apply_pricing_strategy_row_highlight(datatable) {
	var wrapper = datatable && datatable.wrapper;
	if (!wrapper) {
		return;
	}
	$(wrapper).addClass("pricing-strategy-row-highlight");
	if (datatable.pricing_strategy_row_highlight_observer) {
		datatable.pricing_strategy_row_highlight_observer.disconnect();
	}
	var restore_selected_row = function () {
		$(wrapper).find(".pricing-strategy-group-reference-row")
			.removeClass("pricing-strategy-group-reference-row");
		get_pricing_group_reference_row_indexes(
			(frappe.query_report && frappe.query_report.data) || []
		).forEach(function (row_index) {
			$(wrapper).find('.dt-row[data-row-index="' + row_index + '"]')
				.addClass("pricing-strategy-group-reference-row");
		});
		$(wrapper).find(".pricing-strategy-selected-row")
			.removeClass("pricing-strategy-selected-row");
		if (datatable.pricing_strategy_selected_row_index === undefined ||
				datatable.pricing_strategy_selected_row_index === null) {
			return;
		}
		$(wrapper).find(
			'.dt-row[data-row-index="' + datatable.pricing_strategy_selected_row_index + '"]'
		).addClass("pricing-strategy-selected-row");
	};
	if (datatable.bodyScrollable && window.MutationObserver) {
		datatable.pricing_strategy_row_highlight_observer = new MutationObserver(function () {
			window.requestAnimationFrame(restore_selected_row);
		});
		datatable.pricing_strategy_row_highlight_observer.observe(
			datatable.bodyScrollable, {childList: true, subtree: true}
		);
	}
	$(wrapper)
		.off("click.pricing_strategy_row_highlight")
		.on("click.pricing_strategy_row_highlight", ".dt-row .dt-cell", function () {
			var selected_row = $(this).closest(".dt-row");
			if (selected_row.hasClass("dt-row-header") ||
					selected_row.hasClass("dt-row-filter") ||
					selected_row.closest(".dt-footer").length) {
				return;
			}
			var row_index = selected_row.attr("data-row-index");
			if (!/^\d+$/.test(row_index || "")) {
				return;
			}
			datatable.pricing_strategy_selected_row_index = Number(row_index);
			restore_selected_row();
		});
	var style = $("#pricing-strategy-row-highlight-style");
	if (!style.length) {
		style = $("<style id='pricing-strategy-row-highlight-style'></style>").appendTo("head");
	}
	style.text(
		".pricing-strategy-row-highlight .pricing-strategy-group-reference-row .dt-cell{" +
		"background:#fdecec !important;}" +
		".pricing-strategy-row-highlight .pricing-strategy-selected-row .dt-cell{" +
		"background:#fff3cd !important;}"
	);
	restore_selected_row();
}

function get_expense_per_unit_tooltip(data) {
	if (!data || data.expense_per_unit === null || data.expense_per_unit === undefined) {
		return "";
	}
	var source = data.expense_source || __("Unavailable");
	var lines = [];
	var allocated_expense = flt(data.allocated_expense);
	var net_cogs = flt(data.net_cogs);
	var sales_qty = flt(data.sales_qty);
	var expense_per_unit = flt(data.expense_per_unit);
	var company_expense_ratio = flt(data.company_expense_ratio) * 100;

	lines.push(__("Total Net Expense") + ": " + format_currency(flt(data.company_expense_total)));
	lines.push(__("Total Company Net COGS") + ": " + format_currency(flt(data.company_net_cogs)));
	lines.push(__("Company Expense Ratio") + ": " + company_expense_ratio.toFixed(3) + "%");
	lines.push(__("Expense allocation basis") + ": " + __(source));

	if (source === "Actual period COGS" && net_cogs > 0 && sales_qty > 0) {
		lines.push(__("Item Net COGS") + ": " + format_currency(net_cogs));
		lines.push(__("Allocated Expense") + ": " + format_currency(allocated_expense));
		lines.push(__("Sales Quantity") + ": " + sales_qty);
		lines.push(
			__("Expense / Unit") + ": " + format_currency(allocated_expense) +
			" / " + sales_qty + " = " + format_currency(expense_per_unit)
		);
	} else if (source === "Base Cost fallback" && flt(data.selected_base_cost) > 0) {
		var base_cost = flt(data.selected_base_cost);
		lines.push(__("Base Cost") + ": " + format_currency(base_cost));
		lines.push(
			__("Expense / Unit") + ": " + format_currency(base_cost) +
			" x " + company_expense_ratio.toFixed(3) + "% = " + format_currency(expense_per_unit)
		);
	} else {
		lines.push(__("Expense / Unit") + ": " + format_currency(expense_per_unit));
	}
	return lines.join("\n");
}

function get_pricing_update_item_codes(report) {
	var item_codes = [];
	var seen = {};
	var report_rows = report.data || [];
	if (report.raw_data && report.raw_data.add_total_row && report_rows.length) {
		report_rows = report_rows.slice(0, -1);
	}
	report_rows.forEach(function (row) {
		var item_code = row && row.item_code ? String(row.item_code).trim() : "";
		if (!item_code || seen[item_code]) {
			return;
		}
		seen[item_code] = true;
		item_codes.push(item_code);
	});
	return {
		item_codes: item_codes.slice(0, 50),
		all_item_codes: item_codes,
		total_count: item_codes.length
	};
}

function show_pricing_rule_update_dialog(report) {
	var prepared_report_name = report.raw_data && report.raw_data.doc && report.raw_data.doc.name;
	if (!prepared_report_name) {
		frappe.msgprint(__(
			"Open a completed Pricing Strategy Analysis Prepared Report before updating Pricing Rules."
		));
		return;
	}
	var selection = get_pricing_update_item_codes(report);
	if (!selection.item_codes.length) {
		frappe.msgprint(__("There are no item rows available for Pricing Rule update."));
		return;
	}
	frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.preview_pricing_rule_update",
		freeze: true,
		freeze_message: __("Preparing Pricing Rule update preview..."),
		args: {
			prepared_report_name: prepared_report_name,
			item_codes: JSON.stringify(selection.item_codes)
		},
		callback: function (response) {
			var preview = response.message;
			if (!preview || !preview.entries || !preview.entries.length) {
				frappe.msgprint(__("There are no Pricing Rule changes to preview."));
				return;
			}
			var limit_notice = selection.total_count > 50
				? '<p class="text-warning"><strong>' +
					__("Only the first 50 Items are included from {0} displayed Items.", [
						selection.total_count
					]) + '</strong></p>'
				: "";
			var summary = '<p><strong>' + __("Prepared Report") + ':</strong> ' +
				frappe.utils.escape_html(prepared_report_name) + '</p>' + limit_notice +
				'<p>' + __("Create: {0}, Update: {1}, Unchanged: {2}", [
					preview.counts.create, preview.counts.update, preview.counts.unchanged
				]) + '</p>';
			var dialog = new frappe.ui.Dialog({
				title: __("Update Pricing Rule"),
				fields: [
					{fieldtype: "HTML", options: summary},
					{
						fieldname: "pricing_rule_updates", fieldtype: "Table",
						label: __("Pricing Rule Changes"), cannot_add_rows: true,
						cannot_delete_rows: true, in_place_edit: false,
						data: preview.entries,
						get_data: function () { return preview.entries; },
						fields: [
							{fieldname: "item_code", fieldtype: "Data", label: __("Item Code"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "item_name", fieldtype: "Data", label: __("Item Name"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "minimum_qty", fieldtype: "Float", label: __("Min Qty"),
								in_list_view: 1, read_only: 1, columns: 1},
							{fieldname: "maximum_qty", fieldtype: "Float", label: __("Max Qty"),
								in_list_view: 1, read_only: 1, columns: 1},
							{fieldname: "current_rate", fieldtype: "Currency", label: __("Current Rate"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "rate", fieldtype: "Currency", label: __("New Rate"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "action", fieldtype: "Data", label: __("Action"),
								in_list_view: 1, read_only: 1, columns: 2}
						]
					}
				],
				primary_action_label: __("Continue"),
				primary_action: function () {
					frappe.confirm(
						__("Apply these Pricing Rule changes from Prepared Report {0}?", [
							prepared_report_name
						]),
						function () {
							dialog.get_primary_btn().prop("disabled", true);
							frappe.call({
								method: "worldshading.worldshading.report.pricing_strategy_analysis." +
									"pricing_strategy_analysis.execute_pricing_rule_update",
								freeze: true,
								freeze_message: __("Updating Pricing Rules..."),
								args: {preview_token: preview.token},
								callback: function (update_response) {
									var result = update_response.message || {};
									dialog.hide();
									frappe.msgprint(__(
										"Pricing Rule update completed. Created: {0}, Updated: {1}, Unchanged: {2}.",
										[result.created || 0, result.updated || 0, result.unchanged || 0]
									));
								},
								error: function () {
									dialog.get_primary_btn().prop("disabled", false);
								}
							});
						}
					);
				}
			});
			dialog.show();
			dialog.$wrapper.find(".modal-dialog").css({width: "1200px", "max-width": "96vw"});
		}
	});
}

function show_item_price_update_dialog(report) {
	var prepared_report_name = report.raw_data && report.raw_data.doc &&
		report.raw_data.doc.name;
	if (!prepared_report_name) {
		frappe.msgprint(__(
			"Open a completed Pricing Strategy Analysis Prepared Report before updating Item Prices."
		));
		return;
	}
	var selection = get_pricing_update_item_codes(report);
	if (!selection.item_codes.length) {
		frappe.msgprint(__("There are no item rows available for Item Price update."));
		return;
	}

	frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.preview_item_price_update",
		freeze: true,
		freeze_message: __("Preparing Item Price update preview..."),
		args: {
			prepared_report_name: prepared_report_name,
			item_codes: JSON.stringify(selection.all_item_codes)
		},
		callback: function (response) {
			var preview = response.message;
			if (!preview || !preview.entries || !preview.entries.length) {
				frappe.msgprint(__("There are no Item Price changes to preview."));
				return;
			}
			var limit_notice = get_item_price_limit_notice(selection, preview);
			var scope_configuration = get_item_price_scope_configuration(preview.entries);
			var scope_options = scope_configuration.options;
			var default_scope = scope_configuration.default_scope;
			var dialog = new frappe.ui.Dialog({
				title: __("Update Item Price"),
				fields: [
					{fieldname: "preview_summary", fieldtype: "HTML"},
					{fieldname: "price_list_scope", fieldtype: "Select",
						label: __("Price Lists to Update"), options: scope_options,
						default: default_scope, reqd: 1,
						description: __("Choose whether this update applies to both price lists or only one. Changing this selection resets the preview rows."),
						onchange: function () {
							refresh_item_price_scope_preview(
								dialog, preview, prepared_report_name, limit_notice
							);
						}},
					{fieldtype: "HTML", options: '<p>' +
						__("To remove price rows, tick their left-side row boxes and click Delete. Only rows remaining in the table will be updated.") + '</p>'},
					{
						fieldname: "price_updates",
						fieldtype: "Table",
						label: __("Item Price Changes"),
						cannot_add_rows: true,
						cannot_delete_rows: false,
						in_place_edit: true,
						data: [],
						fields: [
							{fieldname: "item_code", fieldtype: "Data", label: __("Item Code"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "pricing_group", fieldtype: "Data", label: __("Pricing Group"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "price_list", fieldtype: "Data", label: __("Price List"),
								in_list_view: 1, read_only: 1, columns: 1},
							{fieldname: "current_rate", fieldtype: "Currency", label: __("Current Price"),
								in_list_view: 1, read_only: 1, columns: 1},
							{fieldname: "individual_rate", fieldtype: "Currency", label: __("Item Recommendation"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "group_rate", fieldtype: "Currency", label: __("Shared Group Price"),
								in_list_view: 1, read_only: 1, columns: 2},
							{fieldname: "new_rate", fieldtype: "Currency", label: __("New Price"),
								in_list_view: 1, read_only: 1, columns: 1},
							{fieldname: "action", fieldtype: "Data", label: __("Action"),
								in_list_view: 1, read_only: 1, columns: 1}
						]
					}
				],
				primary_action_label: __("Continue"),
				primary_action: function () {
					var scope_entries = filter_item_price_preview_rows(
						preview.entries || [], dialog.get_value("price_list_scope")
					);
					var remaining_rows = dialog.get_value("price_updates") || [];
					var incomplete_groups = get_incomplete_item_price_groups(
						scope_entries, remaining_rows
					);
					if (incomplete_groups.length) {
						frappe.msgprint(__(
							"Keep or remove every Item Price row for these Pricing Groups: {0}",
							[incomplete_groups.join(", ")]
						));
						return;
					}
					var selected_rows = get_remaining_item_price_keys(remaining_rows);
					if (!selected_rows.length) {
						frappe.msgprint(__("Keep at least one Item Price row."));
						return;
					}
					frappe.confirm(
						__("Apply the {0} remaining Item Price rows from Prepared Report {1}?", [
							selected_rows.length, prepared_report_name
						]),
						function () {
							dialog.get_primary_btn().prop("disabled", true);
							frappe.call({
								method: "worldshading.worldshading.report.pricing_strategy_analysis." +
									"pricing_strategy_analysis.execute_item_price_update",
								freeze: true,
								freeze_message: __("Updating Item Prices..."),
								args: {preview_token: preview.token,
									selected_rows: JSON.stringify(selected_rows)},
								callback: function (update_response) {
									var result = update_response.message || {};
									dialog.hide();
									if (result.queued) {
										watch_uploaded_price_update(preview.token);
										return;
									}
									frappe.msgprint(__(
										"Item Price update completed. Created: {0}, Updated: {1}, Unchanged: {2}.",
										[result.created || 0, result.updated || 0, result.unchanged || 0]
									));
								},
								error: function () {
									dialog.get_primary_btn().prop("disabled", false);
								}
							});
						}
					);
				}
			});
			dialog.show();
			dialog.$wrapper.find(".modal-dialog").css({width: "1200px", "max-width": "96vw"});
			refresh_item_price_scope_preview(
				dialog, preview, prepared_report_name, limit_notice
			);
			var price_grid = dialog.fields_dict.price_updates.grid;
			disable_preview_grid_row_forms(price_grid);
			price_grid.wrapper.off("change.item_price_preview")
				.on("change.item_price_preview", function () {
					setTimeout(function () {
						disable_preview_grid_row_forms(price_grid);
					}, 0);
				});
		}
	});
}

function get_item_price_limit_notice(selection, preview) {
	selection = selection || {};
	preview = preview || {};
	if (preview.group_expanded_beyond_limit) {
		return '<p class="text-warning"><strong>' + __(
			"{0} Items included.",
			[preview.requested_item_count]
		) + '</strong></p>';
	}
	if (preview.limited_to_first_50 || selection.total_count > 50) {
		return '<p class="text-warning"><strong>' + __(
			"Only the first 50 Items are included from {0} displayed Items.",
			[selection.total_count]
		) + '</strong></p>';
	}
	return "";
}

function watch_uploaded_price_update(token, campaign) {
	frappe.show_alert(__(campaign ? "Fixed-rate campaign queued." : "Excel Item Price update queued."));
	var checks = 0;
	function poll() {
		frappe.call({
			method: "worldshading.worldshading.report.pricing_strategy_analysis." +
				"pricing_strategy_analysis.get_uploaded_price_update_status",
			args: {preview_token: token}
		}).then(function (response) {
			var result = response.message || {};
			if ((result.state === "Queued" || result.state === "Running") && ++checks < 360) {
				setTimeout(poll, 5000);
				return;
			}
			var message = __("Item Price job: {0}. Created: {1}, Updated: {2}, Unchanged: {3}.",
				[result.state, result.created || 0, result.updated || 0, result.unchanged || 0]);
			if (campaign) {
				message = __("Campaign job: {0}. Pricing Rules created: {1}.", [result.state, result.created || 0]);
			}
			if (result.failed && result.failed.length) {
				message += "<br>" + __("Failed rows") + ": " + frappe.utils.escape_html(
					result.failed.map(function (row) { return row.item_code + " (" + row.price_list + ")"; }).join(", ")
				);
			}
			frappe.msgprint(message);
		});
	}
	setTimeout(poll, 5000);
}

function refresh_item_price_scope_preview(dialog, preview, prepared_report_name, limit_notice) {
	if (!dialog || !dialog.fields_dict.price_updates) {
		return;
	}
	var scope = dialog.get_value("price_list_scope") || "Regular and B2B";
	var scoped_rows = filter_item_price_preview_rows(preview.entries || [], scope);
	var counts = count_item_price_preview_actions(scoped_rows);
	var scoped_skipped = (preview.skipped || []).filter(function (row) {
		return !row.price_kind || scope === "Regular and B2B" ||
			(scope === "Regular Only" && row.price_kind === "Regular") ||
			(scope === "B2B Only" && row.price_kind === "B2B");
	});
	dialog.fields_dict.preview_summary.$wrapper.html(
		'<p><strong>' + __("Prepared Report") + ':</strong> ' +
		frappe.utils.escape_html(prepared_report_name) + '</p>' + (limit_notice || "") +
		'<p>' + __("Create: {0}, Update: {1}, Unchanged: {2}", [
			counts.create, counts.update, counts.unchanged
		]) + '</p>' + get_skipped_update_notice(scoped_skipped)
	);
	var preview_rows = make_mutable_preview_rows(scoped_rows, "item-price-preview");
	dialog.fields_dict.price_updates.df.data = preview_rows;
	dialog.fields_dict.price_updates.grid.refresh();
	disable_preview_grid_row_forms(dialog.fields_dict.price_updates.grid);
}

function get_remaining_item_price_keys(rows) {
	return (rows || []).map(function (row) {
		if (!row || !row.item_code || !row.price_list) {
			return "";
		}
		return String(row.item_code).trim() + "|" + String(row.price_list).trim();
	}).filter(function (key) { return Boolean(key); });
}

function filter_item_price_preview_rows(rows, scope) {
	if (scope === "Regular Only") {
		return (rows || []).filter(function (row) { return row.price_kind === "Regular"; });
	}
	if (scope === "B2B Only") {
		return (rows || []).filter(function (row) { return row.price_kind === "B2B"; });
	}
	return (rows || []).slice();
}

function get_item_price_scope_configuration(rows) {
	var has_regular = (rows || []).some(function (row) { return row.price_kind === "Regular"; });
	var has_b2b = (rows || []).some(function (row) { return row.price_kind === "B2B"; });
	if (has_regular && has_b2b) {
		return {
			options: "Regular and B2B\nRegular Only\nB2B Only",
			default_scope: "Regular and B2B"
		};
	}
	if (has_b2b) {
		return {options: "B2B Only", default_scope: "B2B Only"};
	}
	return {options: "Regular Only", default_scope: "Regular Only"};
}

function count_item_price_preview_actions(rows) {
	var counts = {create: 0, update: 0, unchanged: 0};
	(rows || []).forEach(function (row) {
		var action = String(row.action || "").toLowerCase();
		if (Object.prototype.hasOwnProperty.call(counts, action)) {
			counts[action] += 1;
		}
	});
	return counts;
}

function get_incomplete_item_price_groups(all_rows, remaining_rows) {
	var expected = {};
	var remaining = {};
	var groups = {};
	(all_rows || []).forEach(function (row) {
		if (row && row.group_key) {
			var scope_key = row.group_key + "|" + (row.price_kind || row.price_list || "");
			expected[scope_key] = (expected[scope_key] || 0) + 1;
			groups[scope_key] = row.group_key;
		}
	});
	(remaining_rows || []).forEach(function (row) {
		if (row && row.group_key) {
			var scope_key = row.group_key + "|" + (row.price_kind || row.price_list || "");
			remaining[scope_key] = (remaining[scope_key] || 0) + 1;
		}
	});
	var incomplete = {};
	Object.keys(remaining).forEach(function (scope_key) {
		if (remaining[scope_key] !== expected[scope_key]) {
			incomplete[groups[scope_key]] = true;
		}
	});
	return Object.keys(incomplete).sort();
}

function make_mutable_preview_rows(rows, prefix) {
	return (rows || []).map(function (source, index) {
		var row = {};
		Object.keys(source || {}).forEach(function (key) {
			row[key] = source[key];
		});
		row.name = prefix + "-" + (index + 1);
		row.idx = index + 1;
		return row;
	});
}

function get_pricing_rule_item_preview_fields(tier_count, fixed_rate) {
	var fields = [
		{fieldname: "item_code", fieldtype: "Data", label: __("Item Code"),
			in_list_view: 1, read_only: 1, columns: 2},
		{fieldname: "item_name", fieldtype: "Data", label: __("Item Name"),
			in_list_view: 1, read_only: 1, columns: 2},
		{fieldname: "pricing_group", fieldtype: "Data", label: __("Pricing Group"),
			in_list_view: 1, read_only: 1, columns: 2}
	];
	if (fixed_rate) fields.pop();
	for (var index = 1; index <= tier_count; index++) {
		fields.push({
			fieldname: "tier_" + index + (fixed_rate ? "_net" : "_discount_percent"),
			fieldtype: fixed_rate ? "Currency" : "Percent",
			label: __(fixed_rate ? "Tier {0} Rate" : "Tier {0} %", [index]), in_list_view: 1,
			read_only: 1, columns: 1
		});
	}
	return fields;
}

function get_remaining_pricing_rule_item_codes(rows) {
	return (rows || []).map(function (row) {
		return row && row.item_code ? String(row.item_code).trim() : "";
	}).filter(function (item_code) { return Boolean(item_code); });
}

function get_incomplete_pricing_rule_groups(all_rows, remaining_rows) {
	var expected = {};
	var remaining = {};
	(all_rows || []).forEach(function (row) {
		if (row && row.group_key) {
			expected[row.group_key] = (expected[row.group_key] || 0) + 1;
		}
	});
	(remaining_rows || []).forEach(function (row) {
		if (row && row.group_key) {
			remaining[row.group_key] = (remaining[row.group_key] || 0) + 1;
		}
	});
	return Object.keys(remaining).filter(function (group_key) {
		return remaining[group_key] !== expected[group_key];
	}).sort();
}

function disable_preview_grid_row_forms(grid) {
	(grid && grid.grid_rows || []).forEach(function (grid_row) {
		grid_row.toggle_view = function () {};
	});
}

function get_skipped_update_notice(skipped) {
	if (!skipped || !skipped.length) {
		return "";
	}
	var unique_items = {};
	skipped.forEach(function (row) {
		if (row && row.item_code) {
			unique_items[row.item_code] = true;
		}
	});
	var count = Object.keys(unique_items).length || skipped.length;
	return '<div class="alert alert-warning"><strong>' +
		__("{0} items skipped because no valid recommended price was available.", [count]) +
		"</strong></div>";
}

function get_pricing_rule_mode(value) {
	if (value === "Separate by Item") {
		return "separate";
	}
	if (value === "Group by Same Discount") {
		return "same_discount";
	}
	return "combined";
}

function get_effective_mixed_conditions(rule_mode, value) {
	return rule_mode === "separate" ? 0 : (Number(value) === 1 ? 1 : 0);
}

function show_fixed_rate_rule_summary(plan, item_dialog) {
	var method = "worldshading.worldshading.report.pricing_strategy_analysis.pricing_strategy_analysis.";
	var content = $("<div></div>");
	$("<p></p>").text(__("{0} tier rules · All selling price lists · {1} to {2} · Priority {3}",
		[plan.entries.length, plan.start, plan.end, plan.priority])).appendTo(content);
	if (plan.skipped.length) {
		$("<p class='text-warning'></p>").text(__("Missing positive tier rates: {0}", [plan.skipped.join(", ")])).appendTo(content);
	}
	if (plan.conflicts.length) {
		$("<p class='text-warning'></p>").text(__("Overlapping item rules: {0}", [
			plan.conflicts.map(function (row) { return row.rule + " (" + row.priority + ")"; }).join(", ")
		])).appendTo(content);
	}
	var blocked = plan.conflicts.some(function (row) { return row.blocking; });
	if (blocked) {
		$("<p class='text-warning'></p>").text(__("Resolve equal or higher priorities and stacking before creating these rules.")).appendTo(content);
	}
	var table = $("<table class='table table-bordered table-condensed'></table>")
		.appendTo($("<div style='max-height:45vh;overflow:auto'></div>").appendTo(content));
	var header = $("<tr></tr>").appendTo($("<thead></thead>").appendTo(table));
	["Tier", "Quantity", "Item Codes", "UOM", "Rate"].forEach(function (label) {
		$("<th></th>").text(__(label)).appendTo(header);
	});
	var body = $("<tbody></tbody>").appendTo(table);
	plan.entries.forEach(function (row) {
		var cells = $("<tr></tr>").appendTo(body);
		[row.tier, row.maximum ? row.minimum + "–" + row.maximum : row.minimum + "+",
			row.items.map(function (item) { return item.item_code; }).join(", "),
			row.uom, plan.currency + " " + row.rate].forEach(function (value) {
			$("<td></td>").text(value).appendTo(cells);
		});
	});
	var preview = new frappe.ui.Dialog({
		title: __("Review Fixed-Rate Rules"),
		fields: [{fieldtype: "HTML", options: content.html()}],
		primary_action_label: __("Create Campaign Rules"),
		primary_action: function () {
			if (blocked || !plan.entries.length) return;
			preview.get_primary_btn().prop("disabled", true);
			frappe.call({
				method: method + "enqueue_fixed_rate_campaign",
				args: {token: plan.token},
				callback: function () {
					preview.hide();
					item_dialog.hide();
					watch_uploaded_price_update(plan.token, true);
				},
				error: function () { preview.get_primary_btn().prop("disabled", false); }
			});
		}
	});
	preview.show();
	preview.get_primary_btn().prop("disabled", blocked || !plan.entries.length);
}

function show_bulk_pricing_rule_update_dialog(report, fixed_rate) {
	var prepared_report_name = report.raw_data && report.raw_data.doc && report.raw_data.doc.name;
	if (!prepared_report_name) {
		frappe.msgprint(__("Open a completed Pricing Strategy Analysis Prepared Report before updating Pricing Rules."));
		return;
	}
	var selection = get_pricing_update_item_codes(report);
	if (!selection.item_codes.length) {
		frappe.msgprint(__("There are no item rows available for Pricing Rule update."));
		return;
	}
	frappe.call({
		method: "worldshading.worldshading.report.pricing_strategy_analysis." +
			"pricing_strategy_analysis.preview_bulk_pricing_rule_update",
		freeze: true,
		freeze_message: __("Preparing item preview..."),
		args: {prepared_report_name: prepared_report_name,
			item_codes: JSON.stringify(fixed_rate || report.get_filter_value("uploaded_item_codes")
				? selection.all_item_codes : selection.item_codes), fixed_rate: fixed_rate ? 1 : 0},
		callback: function (response) {
			var preview = response.message || {};
			var item_fields = get_pricing_rule_item_preview_fields(preview.tiers, fixed_rate);
			var pricing_rule_item_rows = make_mutable_preview_rows(
				preview.items || [], "pricing-rule-item"
			);
			var notice = preview.limited_to_first_50
				? '<p class="text-warning"><strong>' +
					__("Only the first 50 Items are included from {0} displayed Items.", [selection.total_count]) +
					'</strong></p>' : "";
			notice += get_skipped_update_notice(preview.skipped);
			var item_dialog = new frappe.ui.Dialog({
				title: __("Select Items for Pricing Rules"),
				fields: [
					{fieldtype: "HTML", options: notice +
						'<p>' + __("To remove Items, tick their left-side row boxes and click Delete. Every Item remaining in the table will be included.") + '</p>'},
					{fieldname: "rule_mode", fieldtype: "Select", label: __("Rule Creation Mode"),
						options: fixed_rate ? "Separate by Item\nGroup by Same Rate" : "Combined\nSeparate by Item\nGroup by Same Discount",
						default: fixed_rate ? "Separate by Item" : "Combined", reqd: 1,
						description: fixed_rate ? __("Group by Same Rate shares a rule only when the tier rate and UOM match.") : __("Combined uses one editable average per tier. Separate keeps each Item's exact discount. Group by Same Discount combines only Items with equal discounts.")},
					].concat(fixed_rate ? [
					{fieldname: "start", label: __("Valid From"), fieldtype: "Date", reqd: 1},
					{fieldname: "end", label: __("Valid Upto"), fieldtype: "Date", reqd: 1},
					{fieldname: "priority", label: __("Priority"), fieldtype: "Int", reqd: 1}
					] : [
					{fieldname: "rule_set_name", fieldtype: "Data", label: __("Rule Set Name"),
						default: preview.default_rule_set_name || "Selected Items", reqd: 1,
						description: __("Naming format: PSA - {Rule Set Name} - Tier 1. Change only this Rule Set Name; PSA and the tier are added automatically. Using the same name and mode updates matching rules.")},
					{fieldname: "mixed_conditions", fieldtype: "Check",
						label: __("Mixed Conditions"), default: 0,
						depends_on: "eval:doc.rule_mode!='Separate by Item'",
						description: __("Quantities from different selected Items are combined to reach the tier quantity. Example: 3 + 2 qualifies for a minimum quantity of 5.")},
					], [
					{fieldname: "pricing_rule_items", fieldtype: "Table", label: __(fixed_rate ? "Items and Tier Rates" : "Items and Suggested Discounts"),
						cannot_add_rows: true, cannot_delete_rows: false, in_place_edit: true,
						data: pricing_rule_item_rows,
						fields: item_fields}
				]),
				primary_action_label: __("Review Tier Rules"),
				primary_action: function () {
					var values = item_dialog.get_values();
					if (!values) {
						return;
					}
					var rows = item_dialog.get_value("pricing_rule_items") || [];
					var incomplete_groups = get_incomplete_pricing_rule_groups(
						preview.items || [], rows
					);
					if (incomplete_groups.length) {
						frappe.msgprint(__(
							"Keep or remove every Item for these Pricing Groups: {0}",
							[incomplete_groups.join(", ")]
						));
						return;
					}
					var selected_codes = get_remaining_pricing_rule_item_codes(rows);
					if (!selected_codes.length) {
						frappe.msgprint(__("Select at least one Item."));
						return;
					}
					if (fixed_rate) {
						frappe.call({
							method: "worldshading.worldshading.report.pricing_strategy_analysis." +
								"pricing_strategy_analysis.preview_fixed_rate_campaign",
							freeze: true,
							args: {prepared_report_name: prepared_report_name, item_codes: JSON.stringify(selected_codes),
								start: values.start, end: values.end, priority: values.priority,
								mode: values.rule_mode === "Group by Same Rate" ? "same_rate" : "separate"},
							callback: function (response) {
								if (response.message) show_fixed_rate_rule_summary(response.message, item_dialog);
							}
						});
						return;
					}
					var rule_mode = get_pricing_rule_mode(values.rule_mode);
					frappe.call({
						method: "worldshading.worldshading.report.pricing_strategy_analysis." +
							"pricing_strategy_analysis.preview_bulk_pricing_rule_summary",
						freeze: true,
						freeze_message: __("Calculating tier averages..."),
						args: {preview_token: preview.token, item_codes: JSON.stringify(selected_codes),
							rule_mode: rule_mode, rule_set_name: values.rule_set_name,
							mixed_conditions: get_effective_mixed_conditions(
								rule_mode, values.mixed_conditions)},
						callback: function (summary_response) {
							var summary = summary_response.message || {};
							item_dialog.hide();
							show_bulk_pricing_rule_summary_dialog(summary);
						}
					});
				}
			});
			item_dialog.show();
			item_dialog.$wrapper.find(".modal-dialog").css({width: "1200px", "max-width": "96vw"});
			var item_grid = item_dialog.fields_dict.pricing_rule_items.grid;
			disable_preview_grid_row_forms(item_grid);
			item_grid.wrapper.off("change.pricing_rule_preview")
				.on("change.pricing_rule_preview", function () {
					setTimeout(function () {
						disable_preview_grid_row_forms(item_grid);
					}, 0);
				});
		}
	});
}

function pricing_rule_overlap_warning(conflicts) {
	if (!conflicts || !conflicts.length) return "";
	return '<p class="text-warning"><strong>' +
		__("Overlapping active Pricing Rules") + '</strong><br>' +
		frappe.utils.escape_html(conflicts.join("; ")) + '<br>' +
		__("Review Priority on the overlapping rules. Use a higher priority for the intended rule, check Apply Multiple Pricing Rules, and verify the selling price.") + '</p>';
}

function show_bulk_pricing_rule_summary_dialog(summary) {
	var mode_message = summary.rule_mode === "separate"
		? __("A separate Pricing Rule will be saved for every selected Item and tier.")
		: (summary.rule_mode === "same_discount"
			? __("Items with the same discount will share one Pricing Rule for that tier.")
			: __("One combined Pricing Rule will be saved for each tier."));
	var summary_dialog = new frappe.ui.Dialog({
		title: __("Confirm Tier Pricing Rules"),
		fields: [
			{fieldtype: "HTML", options: '<p><strong>' + __("Rule Set") + ":</strong> " +
				frappe.utils.escape_html(summary.rule_set_name || "") + '</p><p>' +
				__("Selected Items: {0}.", [summary.selected_item_count || 0]) + " " +
				mode_message + '</p><p>' +
				__("You may edit the Final Discount % before continuing.") + '</p>' +
				pricing_rule_overlap_warning(summary.conflicts)},
			{fieldname: "tier_rules", fieldtype: "Table", label: __("Tier Rules"),
				cannot_add_rows: true, cannot_delete_rows: true, in_place_edit: true,
				data: summary.entries || [], get_data: function () { return summary.entries || []; },
				fields: get_pricing_rule_tier_summary_fields()}
		],
		primary_action_label: __("Continue"),
		primary_action: function () {
			var tiers = (summary_dialog.get_value("tier_rules") || []).filter(function (row) {
				return Number(row.included) === 1;
			});
			if (!tiers.length) {
				frappe.msgprint(__("Include at least one quantity tier."));
				return;
			}
			frappe.confirm(__("Create or update these quantity Pricing Rules?") +
				pricing_rule_overlap_warning(summary.conflicts), function () {
				summary_dialog.get_primary_btn().prop("disabled", true);
				frappe.call({
					method: "worldshading.worldshading.report.pricing_strategy_analysis." +
						"pricing_strategy_analysis.execute_bulk_pricing_rule_update",
					freeze: true, freeze_message: __("Updating Pricing Rules..."),
					args: {preview_token: summary.token, tier_discounts: JSON.stringify(tiers)},
					callback: function (response) {
						var result = response.message || {};
						summary_dialog.hide();
						frappe.msgprint(__(
							"Pricing Rule update completed. Created: {0}, Updated: {1}, Unchanged: {2}.",
							[result.created || 0, result.updated || 0, result.unchanged || 0]
						) + pricing_rule_overlap_warning(result.conflicts));
					},
					error: function () { summary_dialog.get_primary_btn().prop("disabled", false); }
				});
			});
		}
	});
	summary_dialog.show();
	summary_dialog.$wrapper.find(".modal-dialog").css({width: "1100px", "max-width": "96vw"});
	summary_dialog.fields_dict.tier_rules.grid.wrapper
		.find(".grid-row-check, .grid-remove-rows").hide();
}

function get_pricing_rule_tier_summary_fields() {
	return [
		{fieldname: "included", fieldtype: "Check", label: __("Include"),
			in_list_view: 1, columns: 1},
		{fieldname: "tier_index", fieldtype: "Int", label: __("Tier"),
			in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "minimum_qty", fieldtype: "Float", label: __("Min Qty"),
			in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "maximum_qty", fieldtype: "Float", label: __("Max Qty"),
			in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "item_count", fieldtype: "Int", label: __("Items"),
			in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "suggested_average_discount", fieldtype: "Percent",
			label: __("Suggested %"), in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "current_discount_percentage", fieldtype: "Percent",
			label: __("Current %"), in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "final_discount_percentage", fieldtype: "Percent",
			label: __("Final Discount %"), in_list_view: 1, columns: 2},
		{fieldname: "action", fieldtype: "Data", label: __("Action"),
			in_list_view: 1, read_only: 1, columns: 1},
		{fieldname: "rule_key", fieldtype: "Data", label: __("Rule Key"), read_only: 1}
	];
}

function render_uploaded_item_selection(report, selection) {
	if (selection === undefined) selection = report.get_filter_value("uploaded_item_codes");
	var codes;
	try {
		codes = JSON.parse(selection || "[]");
	} catch (error) {
		codes = [];
	}
	var form = report.page.main.find(".page-form");
	form.children(".pricing-upload-selection").remove();
	var has_selection = Array.isArray(codes) && codes.length > 0;
	if (report.pricing_upload_button) {
		report.pricing_upload_button.text(__(has_selection ? "Clear Uploaded Items" : "Upload Item Codes"));
	}
	if (!has_selection) return;
	var line = $("<div class='pricing-upload-selection' style='display:inline-flex;align-items:center;min-height:50px;padding:13px 8px 0'></div>");
	var sales_filter = report.get_filter("exclude_items_without_sales");
	if (sales_filter && sales_filter.wrapper) {
		line.insertAfter(sales_filter.wrapper);
	} else {
		line.appendTo(form);
	}

	$("<strong style='margin-left:8px'></strong>")
		.text(__("Excel selection: {0} item codes", [codes.length])).appendTo(line);
	$("<button type='button' class='btn btn-link btn-xs'></button>")
		.text(__("View Item Codes")).appendTo(line).on("click", function () {
			var dialog = new frappe.ui.Dialog({
				title: __("Uploaded Item Codes"),
				fields: [{fieldname: "selection", fieldtype: "HTML"}]
			});
			var wrapper = dialog.fields_dict.selection.$wrapper;
			var list = $("<textarea class='form-control' readonly></textarea>")
				.css({height: "320px", maxHeight: "50vh", resize: "vertical"});
			$("<input type='search' class='form-control' style='margin-bottom:8px'>")
				.attr("placeholder", __("Search item codes"))
				.attr("aria-label", __("Search item codes"))
				.appendTo(wrapper).on("input", function () {
					var query = this.value.toLowerCase();
					list.val(codes.filter(function (code) {
						return String(code).toLowerCase().indexOf(query) !== -1;
					}).join("\n"));
				});
			list.attr("aria-label", __("Uploaded Item Codes")).val(codes.join("\n")).appendTo(wrapper);
			dialog.show();
		});
}

function enable_pricing_upload_post_requests() {
	var call = frappe.call;
	if (call.pricing_upload_post_requests) return;
	// Frappe v12 sends prepared report filters in GET URLs by default.
	frappe.call = function (options) {
		if (options && options.type === "GET" && options.args &&
			options.args.report_name === "Pricing Strategy Analysis" &&
			options.args.filters && options.args.filters.uploaded_item_codes &&
			(options.method === "frappe.desk.query_report.run" ||
				options.method === "frappe.desk.query_report.background_enqueue_run")) {
			options = Object.assign({}, options, {type: "POST"});
		}
		var args = Array.prototype.slice.call(arguments);
		args[0] = options;
		return call.apply(this, args);
	};
	frappe.call.pricing_upload_post_requests = true;
}

function upload_pricing_item_codes(report) {
	var input = document.createElement("input");
	input.type = "file";
	input.accept = ".xlsx";
	input.onchange = function () {
		var file = input.files[0];
		if (!file) return;
		if (!/\.xlsx$/i.test(file.name) || file.size > 1000000) {
			frappe.msgprint(__("Choose an .xlsx workbook under 1 MB."));
			return;
		}
		var reader = new FileReader();
		reader.onerror = function () {
			frappe.msgprint(__("Could not read the selected workbook."));
		};
		reader.onload = function () {
			frappe.call({
				method: "worldshading.worldshading.report.pricing_strategy_analysis." +
					"pricing_strategy_analysis.read_pricing_item_workbook",
				args: {content: reader.result.split(",")[1]},
				freeze: true
			}).then(function (response) {
				var result = response.message;
				if (!result) return;
				var message = __("Matched {0} item codes.", [result.item_codes.length]);
				if (result.skipped.length) {
					message += "<br>" + __("Unavailable item codes") + ": " +
						frappe.utils.escape_html(result.skipped.join(", "));
				}
				if (result.item_codes.length) {
					var codes = JSON.stringify(result.item_codes);
					report.set_filter_value("uploaded_item_codes", codes);
					render_uploaded_item_selection(report, codes);
				} else {
					message += "<br>" + __("The previous report selection is still active.");
				}
				frappe.msgprint(message);
			});
		};
		reader.readAsDataURL(file);
	};
	input.click();
}

frappe.query_reports["Pricing Strategy Analysis"] = {
		"onload": function (report) {
		enable_pricing_upload_post_requests();
		apply_pricing_strategy_filter_labels(report);
		report.pricing_strategy_simple_view = false;
		report.pricing_upload_button = report.page.add_inner_button(__("Upload Item Codes"), function () {
			if (report.get_filter_value("uploaded_item_codes")) {
				report.set_filter_value("uploaded_item_codes", "");
				render_uploaded_item_selection(report, "");
			} else {
				frappe.confirm(
					__("Make sure the first sheet of your Excel file has a column titled Item Code, with the header within the first 10 rows. Continue to select the file?"),
					function () {
						upload_pricing_item_codes(report);
					}
				);
			}
		});
		report.pricing_upload_button.prependTo(report.pricing_upload_button.parent());
		var view_button = report.page.add_inner_button(__("Simple Price View"), function () {
			report.pricing_strategy_simple_view = !report.pricing_strategy_simple_view;
			apply_pricing_strategy_simple_view(
				report.datatable, report.pricing_strategy_simple_view
			);
			if (view_button && view_button.text) {
				view_button.text(__(report.pricing_strategy_simple_view
					? "Full Analysis View" : "Simple Price View"));
			}
		});
		report.page.add_inner_button(__("Update Item Price"), function () {
			show_item_price_update_dialog(report);
		});
		render_uploaded_item_selection(report);
		report.page.add_inner_button(__("Update Pricing Rule"), function () {
			var choice = new frappe.ui.Dialog({
				title: __("Update Pricing Rule"),
				fields: [{fieldname: "rule_type", label: __("Rule Type"), fieldtype: "Select",
					options: "Discount Percentage\nFixed Rate", default: "Discount Percentage", reqd: 1}],
				primary_action_label: __("Continue"),
				primary_action: function (values) {
					choice.hide();
					show_bulk_pricing_rule_update_dialog(report, values.rule_type === "Fixed Rate");
				}
			});
			choice.show();
		});
		return restore_prepared_pricing_strategy_filters(report);
	},
	"after_datatable_render": function (datatable) {
		apply_pricing_strategy_sticky_columns(datatable);
		apply_pricing_strategy_column_colors(datatable);
		apply_pricing_strategy_row_highlight(datatable);
		apply_pricing_strategy_simple_view(
			datatable,
			Boolean(frappe.query_report && frappe.query_report.pricing_strategy_simple_view)
		);
	},
	"formatter": function (value, row, column, data, default_formatter) {
		var summary_label = get_pricing_group_summary_label(column.fieldname, data);
		if (summary_label) {
			var summary_label_tooltip = get_pricing_group_summary_tooltip(
				column.fieldname, data
			);
			return '<strong title="' + frappe.utils.escape_html(summary_label_tooltip) + '">' +
				frappe.utils.escape_html(__(summary_label)) + '</strong>';
		}
		if (should_blank_pricing_group_summary_field(column.fieldname, data)) {
			return "";
		}
		var formatted_value = default_formatter(value, row, column, data);
		var group_summary_tooltip = get_pricing_group_summary_tooltip(
			column.fieldname, data
		);
		if (group_summary_tooltip) {
			return '<strong title="' + frappe.utils.escape_html(group_summary_tooltip) + '">' +
				formatted_value + '</strong>';
		}
		if (column.fieldname === "selected_base_cost") {
			var base_cost_tooltip = get_base_cost_tooltip(data);
			if (base_cost_tooltip) {
				return '<span title="' + frappe.utils.escape_html(base_cost_tooltip) + '">' +
					formatted_value + '</span>';
			}
		}
		if (column.fieldname === "expense_per_unit") {
			var tooltip = get_expense_per_unit_tooltip(data);
			if (tooltip) {
				return '<span title="' + frappe.utils.escape_html(tooltip) + '">' +
					formatted_value + '</span>';
			}
		}
		if (column.fieldname === "pricing_group_status") {
			var group_tooltip = get_pricing_group_status_tooltip(data);
			if (group_tooltip) {
				return '<span title="' + frappe.utils.escape_html(group_tooltip) + '">' +
					formatted_value + '</span>';
			}
		}
		var price_tooltip = get_recommended_price_tooltip(column.fieldname, data);
		if (price_tooltip) {
			return '<span title="' + frappe.utils.escape_html(price_tooltip) + '">' +
				formatted_value + '</span>';
		}
		return formatted_value;
	},
	"filters": [
		{
			"fieldname": "pricing_group", "label": __("Pricing Group"),
			"fieldtype": "Link", "options": "Pricing Group",
			"get_query": function () { return {"filters": {"disabled": 0}}; },
			"on_change": function () {
				load_pricing_group_configuration(frappe.query_report);
			}
		},
		{
			"fieldname": "company", "label": __("Company"), "fieldtype": "Link",
			"options": "Company", "reqd": 1, "default": frappe.defaults.get_user_default("Company")
		},
		{
			"fieldname": "pricing_strategy", "label": __("Pricing Strategy"),
			"fieldtype": "Link", "options": "Pricing Strategy Template", "reqd": 1,
			"get_query": function () {
				return {"filters": {
					"company": frappe.query_report.get_filter_value("company"), "enabled": 1
				}};
			},
			"on_change": function () {
				if (!frappe.query_report.pricing_group_applying_configuration) {
					load_pricing_strategy_settings(frappe.query_report);
				}
			}
		},
		{
			"fieldname": "from_date", "label": __("From Date"), "fieldtype": "Date",
			"reqd": 1, "default": frappe.datetime.add_months(frappe.datetime.get_today(), -12)
		},
		{
			"fieldname": "to_date", "label": __("To Date"), "fieldtype": "Date",
			"reqd": 1, "default": frappe.datetime.get_today()
		},
		{
			"fieldname": "purchase_receipt", "label": __("Purchase Receipt"),
			"fieldtype": "Link", "options": "Purchase Receipt",
			"get_query": function () {
				return {"filters": {
					"company": frappe.query_report.get_filter_value("company"),
					"docstatus": 1,
					"is_return": 0
				}};
			},
			"on_change": function () {
				validate_purchase_receipt_filter(frappe.query_report);
			}
		},
		{"fieldname": "item_group", "label": __("Item Group"), "fieldtype": "Link", "options": "Item Group"},
		{"fieldname": "item", "label": __("Item"), "fieldtype": "Link", "options": "Item"},
		{"fieldname": "stock_uom", "label": __("Stock UOM"), "fieldtype": "Link", "options": "UOM"},
		{"fieldname": "brand", "label": __("Brand"), "fieldtype": "Link", "options": "Brand"},
		{
			"fieldname": "warehouse", "label": __("Warehouse"), "fieldtype": "Link", "options": "Warehouse",
			"get_query": function () {
				return {"filters": {"company": frappe.query_report.get_filter_value("company"), "disabled": 0}};
			}
		},
		{
			"fieldname": "cost_source", "label": __("Cost Basis"), "fieldtype": "Select", "reqd": 1,
			"options": "Current Valuation Rate\nLatest Valuation Rate",
			"default": "Latest Valuation Rate"
		},
		{
			"fieldname": "price_calculation_basis", "label": __("Price Calculation Basis"),
			"fieldtype": "Select", "reqd": 1,
			"options": "Cost Based\nCurrent Regular Price",
			"default": "Cost Based",
			"description": __("Cost Based uses the selected valuation cost and follows the strategy's expense treatment. Current Regular Price keeps Regular unchanged and derives B2B and tier prices from it.")
		},
		{
			"fieldname": "regular_price_list", "label": __("Regular Price List"),
			"fieldtype": "Link", "options": "Price List", "reqd": 1, "read_only": 1, "hidden": 1,
			"get_query": function () { return {"filters": {"selling": 1, "enabled": 1}}; }
		},
		{"fieldname": "regular_markup", "label": __("Regular Price Markup %"), "fieldtype": "Percent", "read_only": 1, "hidden": 1},
		{
			"fieldname": "b2b_price_list", "label": __("B2B Price List"),
			"fieldtype": "Link", "options": "Price List", "read_only": 1, "hidden": 1,
			"get_query": function () { return {"filters": {"selling": 1, "enabled": 1}}; }
		},
		{"fieldname": "b2b_markup", "label": __("B2B Price Markup %"), "fieldtype": "Percent", "read_only": 1, "hidden": 1},
		{
			"fieldname": "indirect_expense_account", "label": __("Indirect Expense Account"),
			"fieldtype": "Link", "options": "Account", "read_only": 1, "hidden": 1
		},
		{"fieldname": "vat_percent", "label": __("VAT %"), "fieldtype": "Percent", "read_only": 1, "hidden": 1},
		{
			"fieldname": "exclude_expense_from_pricing",
			"label": __("Exclude Expense"),
			"fieldtype": "Check", "default": 0, "read_only": 1, "hidden": 1
		},
		{
			"fieldname": "show_pricing_rule_strategy", "label": __("Show Pricing Rule Strategy"),
			"fieldtype": "Check", "default": 0, "read_only": 1, "hidden": 1
		},
		{"fieldname": "pricing_tiers_json", "label": __("Pricing Tiers"), "fieldtype": "Data", "hidden": 1},
		{"fieldname": "uploaded_item_codes", "label": __("Uploaded Item Codes"), "fieldtype": "Data", "hidden": 1},
		{
			"fieldname": "exclude_items_without_sales", "label": __("Exclude Items Without Sales"),
			"fieldtype": "Check", "default": 0
		}
	]
};
