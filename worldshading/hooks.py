# -*- coding: utf-8 -*-
from __future__ import unicode_literals
from . import __version__ as app_version

app_name = "worldshading"
app_title = "Worldshading"
app_publisher = "Hilal Habeeb"
app_description = "Custom developments"
app_icon = "octicon octicon-file-directory"
app_color = "grey"
app_email = "it.development@worldshading.com"
app_license = "MIT"

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/worldshading/css/worldshading.css"
# app_include_js = "/assets/worldshading/js/worldshading.js"




# include js, css files in header of web template
# web_include_css = "/assets/worldshading/css/worldshading.css"
# web_include_js = "/assets/worldshading/js/worldshading.js"

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}
doctype_calendar_js = {
    "Service Visit": "worldshading/worldshading/doctype/service_visit/service_visit_calendar.js"
}
# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
#	"Role": "home_page"
# }

# Website user home page (by function)
# get_website_user_home_page = "worldshading.utils.get_home_page"

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Installation
# ------------

# before_install = "worldshading.install.before_install"
# after_install = "worldshading.install.after_install"

after_install = [
    "worldshading.api.fixed_expense_workflow.setup_workflow",
    "worldshading.api.bank_loan_workflow.setup_workflow",
    "worldshading.api.bank_loan_setup.setup_payment_fields",
    "worldshading.api.fixed_expense_journal.setup_fields"
]

after_migrate = [
    "worldshading.api.fixed_expense_workflow.setup_workflow",
    "worldshading.api.bank_loan_workflow.setup_workflow",
    "worldshading.api.bank_loan_setup.setup_payment_fields",
    "worldshading.api.fixed_expense_payments.ensure_payment_index",
    "worldshading.api.fixed_expense_journal.setup_fields",
    "worldshading.api.currency_exchange.setup_ws_settings_fields"
]

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "worldshading.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
#	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"worldshading.tasks.all"
# 	],
# 	"daily": [
# 		"worldshading.tasks.daily"
# 	],
# 	"hourly": [
# 		"worldshading.tasks.hourly"
# 	],
# 	"weekly": [
# 		"worldshading.tasks.weekly"
# 	]
# 	"monthly": [
# 		"worldshading.tasks.monthly"
# 	]
# }

# Testing
# -------

# before_tests = "worldshading.install.before_tests"

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "worldshading.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "worldshading.task.get_dashboard_data"
# }

override_doctype_dashboards = {
	"GL Payment": "worldshading.dashboards.gl_payment_dashboard.get_data",
	"Item": "worldshading.dashboards.item_dashboard.get_data",
	"Journal Entry": "worldshading.dashboards.journal_entry_dashboard.get_data",
	"Payment Entry": "worldshading.dashboards.payment_entry_dashboard.get_data",
	"Purchase Order": "worldshading.dashboards.purchase_order_dashboard.get_data",
	"Quotation": "worldshading.dashboards.quotation_dashboard.get_data",
	"Sales Order": "worldshading.dashboards.sales_order_dashboard.get_data",
	"Sales Invoice": "worldshading.dashboards.sales_invoice_dashboard.get_data",
}

app_include_css = "/assets/worldshading/css/custom_theme.css"

extend_bootinfo = "worldshading.api.note_popup_audience.filter_note_popups"

app_include_js = [
    "/assets/worldshading/js/pricing_update_notifications.js",
    "/assets/worldshading/js/purchase_order_urgent_popup.js",
    "/assets/worldshading/js/payment_entry_urgent_popup.js",
    "/assets/worldshading/js/gl_payment_urgent_popup.js",
    "/assets/worldshading/js/email_signature_preview.js",
    "/assets/worldshading/js/email_validation.js",
    "/assets/worldshading/js/whatsapp_notification.js",
    "/assets/worldshading/js/customer_quick_entry.js",
    "/assets/worldshading/js/customer_quick_entry_sijilat.js",
    "/assets/worldshading/js/global_list_patch.js",
    "/assets/worldshading/js/report_download_visibility.js",
    "/assets/worldshading/js/pbx_call_popup_test.js",
    "/assets/worldshading/js/notification_sound.js"
]

permission_query_conditions = {
    "Purchase Order": "worldshading.permission.po_query_conditions",
    "Purchase Invoice": "worldshading.permission.pi_query_conditions",
    "Sales Order": "worldshading.permission.so_query_conditions",
    "Sales Invoice": "worldshading.permission.si_query_conditions",
    "Delivery Note": "worldshading.permission.dn_query_conditions",
    "Supplier": "worldshading.permission.supplier_query_conditions",
    "Customer": "worldshading.permission.customer_query_conditions",
    "Payment Entry": "worldshading.permission.pe_query_conditions",
    "Service Visit": "worldshading.permission.sv_query_conditions",
}

has_permission = {
    "List Filter": "worldshading.api.list_filter_permissions.has_permission"
}


scheduler_events = {
    "daily": [

        "worldshading.api.fixed_expense_payments.create_due_payments",
        "worldshading.api.bank_loan_payments.create_due_payments",
        "worldshading.scheduler_events.insurance_reminders.create_insurance_todos",
        "worldshading.scheduler_events.draft_cleanup_schedule.execute",
        "worldshading.scheduler_events.prepared_report_cleanup.execute",
        # "worldshading.scheduler_events.overdue_assignments.assign_overdue_sales_orders",
        "worldshading.scheduler_events.journal_entry_followups.auto_transition_jv",
        "worldshading.scheduler_events.purchase_order_scheduler.auto_update_purchase_order",
        "worldshading.scheduler_events.payment_entry_scheduler.auto_activate_scheduled_payments",
        "worldshading.api.sijilat.mark_expired_customer_crs"
    ],
    "monthly": [
        "worldshading.api.sijilat.enqueue_expired_customer_cr_rechecks"
    ],
    "hourly": [
        "worldshading.scheduler_events.hourly_tasks.assign_unpaid_invoices"
    ],
    
    "cron": {
        "15 2 * * *": [  # 🟢 Auto Reorder at 2:15 AM (low DB load)
            "worldshading.custom_reorder.reorder_item"
        ],

        "30 6 * * *": [  # every day at 6:30 AM
            "worldshading.scheduler_events.quotation_followups.auto_update_followups",
            "worldshading.scheduler_events.service_visit_scheduler.auto_update_service_visits"
        ],

        # Fetch after the daily European reference-rate publication window.
        "15 0 * * *": [
            "worldshading.api.currency_exchange.run_daily"
        ],

        "*/15 * * * *": [
            "worldshading.payments.reconcile.run"
        ],

        "*/5 * * * *": [
            "worldshading.scheduler_events.service_visit_scheduler.send_service_visit_reminders",
            "worldshading.scheduler_events.work_order_scheduler.send_work_order_reminders",
            "worldshading.scheduler_events.sent_items_sync.sync_sent_items",
            "worldshading.api.sijilat.enqueue_existing_customer_cr_verification"
        ],

        # "*/10 7-19 * * *": [
        #     "worldshading.integration.zkteco.attendance_sync.run"
        # ]
    }
}



fixtures = [
    {"doctype": "Custom Script", "filters": [["dt", "in", ["Cheque Book", "Cheque Leaf"]]]},
    {"doctype": "Server Script", "filters": [["name", "in", ["Cheque Book Validation", "Payment Entry Security Cheque Validation"]]]},
    {"doctype": "Workflow", "filters": [["name", "in", ["Payment Entry", "GL Payment"]]]},
    {"doctype": "Workflow State", "filters": [["name", "in", ["Prepare Security Cheque"]]]},
    {"doctype": "Workflow Action Master", "filters": [["name", "in", ["Void Cheque", "Submit Security Cheque"]]]},
    {"doctype": "Custom DocPerm", "filters": [["parent", "in", ["Cheque Book", "Cheque Leaf"]]]},
    {"doctype": "Property Setter", "filters": [["name", "in", ["GL Payment-reference_date-reqd"]]]},
    {
        "doctype": "Custom Field",
        "filters": [
            ["name", "in", [
                "Email Account-custom_default_cc",
                "Purchase Order-custom_is_urgent",
                "Purchase Order-custom_urgent_reason",
                "Payment Entry-custom_is_urgent",
                "Payment Entry-custom_urgent_reason",
                "Payment Entry-cheque_leaf",
                "Payment Entry-custom_cheque_signing_confirmation",
                "GL Payment-cheque_leaf",
                "GL Payment-cheque_payee",
                "GL Payment-custom_cheque_signing_confirmation",
                "GL Payment-custom_is_urgent",
                "GL Payment-custom_urgent_reason",
                "GL Payment-custom_fixed_expense",
                "GL Payment-custom_fixed_expense_section",
                "GL Payment-custom_expense_due_date",
                "GL Payment-custom_expense_amount",
                "GL Payment-custom_fixed_expense_column",
                "GL Payment-custom_close_remaining_balance",
                "GL Payment-custom_adjustment_reason",
                "GL Payment-custom_expense_snapshot",
                "GL Payment-custom_next_balance_due_date",
                "GL Payment-custom_fixed_expense_end",
                "Journal Entry-custom_is_urgent",
                "Journal Entry-custom_urgent_reason"
            ]]
        ]
    },
    {
        "doctype": "DocType",
        "filters": [
            ["name", "in", [
                # Existing (do NOT remove)
                "Repack Production Rule",
                "Source Item",
                "Target Item",

                # New UI-created DocTypes (to protect)
                "Loyalty Trusted Device",
                "API Settings",
                "OTP Log",
                "Cheque Book",
                "Cheque Leaf"
            ]]
        ]
    }
]


doctype_js = {
    "Bank Loan": "public/js/bank_loan_payments.js",
	"Item": "public/js/item_packed_dashboard.js",
	"Purchase Receipt": "public/js/purchase_receipt.js",
	"Purchase Order": "public/js/purchase_order_urgency.js",
    "Payment Request": "public/js/payment_request.js",
	"Payment Entry": [
		"public/js/payment_entry_urgency.js",
		"public/js/payment_entry_dashboard.js",
        "public/js/cheque_payment.js"
	],
	"GL Payment": ["public/js/gl_payment_urgency.js", "public/js/fixed_expense_payment.js",
                   "public/js/cheque_payment.js"],
	"Journal Entry": ["public/js/journal_entry_urgency.js", "public/js/bank_loan_journal.js"],
    "Material Request": "public/js/material_request.js",
    "Quotation": [
        "public/js/production_bom.js",
        "public/js/dynamic_rounding_preview.js"
    ],
    "Sales Order": [
        "public/js/production_bom.js",
        "public/js/dynamic_rounding_preview.js"
    ],
    "Sales Invoice": [
        "public/js/dynamic_rounding_preview.js",
        "public/js/sales_invoice_outstanding.js"
    ],
    "Work Order": "public/js/work_order_team.js",
    "Request for Quotation": "public/js/request_for_quotation.js",
    "Email Account": "public/js/email_account.js"
}



override_whitelisted_methods = {
    "erpnext.accounts.doctype.payment_request.payment_request.make_payment_entry": "worldshading.payments.quotation.make_payment_entry",
    'frappe.desk.query_report.run': 'worldshading.worldshading.report.cashflow_forecast.prepared_access.run',
    'frappe.desk.query_report.background_enqueue_run': 'worldshading.worldshading.report.cashflow_forecast.prepared_access.background_enqueue_run',
    'frappe.desk.query_report.export_query': 'worldshading.worldshading.report.cashflow_forecast.prepared_access.export_query',
    'frappe.core.doctype.prepared_report.prepared_report.download_attachment': 'worldshading.worldshading.report.cashflow_forecast.prepared_access.download_attachment',
    "frappe.desk.form.utils.validate_link": "worldshading.api.legacy_groups.validate_link",
    "frappe.core.doctype.communication.email.make": "worldshading.api.email_signature.make_with_default_cc",
    "erpnext.buying.doctype.request_for_quotation.request_for_quotation.send_supplier_emails": "worldshading.api.request_for_quotation.block_standard_supplier_email_send",
    "worldshading.api.public_pdf.download_public_pdf": "worldshading.api.public_pdf.download_public_pdf",
    "worldshading.api.loyalty.get_loyalty_points": "worldshading.api.loyalty.get_loyalty_points",
    "worldshading.api.otp.send_otp": "worldshading.api.otp.send_otp",
    "worldshading.api.otp.verify_otp": "worldshading.api.otp.verify_otp",
    "worldshading.api.trusted_device.register_trusted_device": "worldshading.api.trusted_device.register_trusted_device",
}

doctype_list_js = {
    "Material Request": "public/js/material_request_list.js",
    "Sales Order": "public/js/sales_order_list.js",
    "Purchase Order": "public/js/purchase_order_list.js",
    "Payment Entry": "public/js/payment_entry_list.js",
    "GL Payment": "public/js/gl_payment_list.js",
    "Journal Entry": "public/js/journal_entry_list.js",
    "Customer": "public/js/customer_list.js",
    # "Purchase Invoice": "public/js/purchase_invoice_list.js",
}



doc_events = {
    "Cheque Book": {
        "validate": "worldshading.api.cheque_register.validate_book",
        "on_trash": "worldshading.api.cheque_register.protect_book_deletion",
        "before_rename": "worldshading.api.cheque_register.protect_rename"
    },
    "Cheque Leaf": {
        "validate": "worldshading.api.cheque_register.validate_leaf",
        "on_trash": "worldshading.api.cheque_register.protect_leaf_deletion",
        "before_rename": "worldshading.api.cheque_register.protect_rename"
    },
    "Item Price": {
        "validate": "worldshading.api.item_price_validation.validate_new_item_price"
    },
    "Fixed Expense": {
        "validate": "worldshading.api.fixed_expense_payments.validate_master"
    },
    "GL Payment": {
        "before_validate": ["worldshading.api.fixed_expense_payments.validate_payment",
                            "worldshading.api.cheque_payments.prepare_payment"],
        "on_update": "worldshading.api.cheque_payments.sync_payment",
        "on_update_after_submit": "worldshading.api.cheque_payments.sync_payment",
        "on_cancel": "worldshading.api.cheque_payments.sync_payment",
        "on_trash": "worldshading.api.cheque_payments.before_delete",
        "on_change": "worldshading.api.urgency_notifications.notify_urgency_change",
        "before_cancel": ["worldshading.api.fixed_expense_payments.before_cancel",
                          "worldshading.api.purchase_order_urgency.clear_cancelled_urgency",
                          "worldshading.api.cheque_payments.before_cancel"],
        "validate": ["worldshading.api.purchase_order_urgency.clear_completed_urgency",
                     "worldshading.api.cheque_payments.validate_payment"],
        "before_update_after_submit": ["worldshading.api.fixed_expense_payments.protect_history",
                                       "worldshading.api.purchase_order_urgency.clear_completed_urgency",
                                       "worldshading.api.cheque_payments.validate_payment"]
    },
    "Purchase Order": {
        "on_change": "worldshading.api.urgency_notifications.notify_urgency_change",
        "before_cancel": "worldshading.api.purchase_order_urgency.clear_cancelled_urgency",
        "validate": "worldshading.api.purchase_order_urgency.clear_completed_urgency",
        "before_update_after_submit": "worldshading.api.purchase_order_urgency.clear_completed_urgency",
        "on_update_after_submit": "worldshading.scheduler_events.purchase_order_scheduler.mark_shipment_followup_completed"
    },
    "*": {
        "on_cancel": [
            "worldshading.events.cancel_assign.assign_to_gm_on_cancel",
            "worldshading.api.whatsapp.handle_whatsapp_event"
        ],
        "on_submit": "worldshading.api.whatsapp.handle_whatsapp_event",
        "after_insert": "worldshading.api.whatsapp.handle_whatsapp_event",
        "on_update_after_submit": "worldshading.api.whatsapp.handle_whatsapp_event",
    },
    
    "Request for Quotation": {
        "validate": [
            "worldshading.api.request_for_quotation.set_total_quantity",
            "worldshading.api.request_for_quotation.set_item_schedule_and_warehouse",
            "worldshading.api.request_for_quotation.set_packing_details",
            "worldshading.api.request_for_quotation.set_last_purchase_details",
            "worldshading.api.request_for_quotation.validate_supplier_item_groups"
        ]
    },

    "Supplier Quotation": {
        "validate": "worldshading.api.supplier_quotation.set_last_supplier_purchase_details",
        "on_update_after_submit": "worldshading.api.supplier_quotation.reject_competing_supplier_quotations"
    },

    "Email Account": {
        "validate": "worldshading.events.email_account.sync_signature_html"
    },

    "Payment Request": {
        "before_validate": "worldshading.payments.quotation.install_quotation_amount_support",
        "before_submit": [
            "worldshading.payments.quotation.validate_quotation_payment_request",
            "worldshading.events.payment_request_email.mute_automatic_email_on_submit"
        ],
        "on_submit": "worldshading.events.payment_request_email.generate_payment_url_without_email"
    },

    "Material Request": {
        "before_submit": "worldshading.events.material_request_event.make_stock_qty_zero"
    },
    "Repack Production Rule": {
        "autoname": "worldshading.api.repack_production_rule.autoname_repack_production_rule"
    },
    "Item": {
		"validate": [
			"worldshading.api.legacy_groups.validate_active_group_assignment",
			"worldshading.worldshading.doctype.pricing_group.pricing_group.validate_item_pricing_group"
		]
    },
    "Supplier": {
        "validate": "worldshading.api.legacy_groups.validate_active_group_assignment"
    },
    "Customer": {
        "validate": [
            "worldshading.api.sijilat.reset_customer_cr_verification",
            "worldshading.api.business_pricing.validate_customer_secret_price_list_assignment"
        ]
    },
    "Item Group": {
        "validate": "worldshading.api.legacy_groups.validate_group_state"
    },
    "Supplier Group": {
        "validate": "worldshading.api.legacy_groups.validate_group_state"
    },
    "Stock Entry": {
        "validate": "worldshading.api.repack_validation.validate_repack_quantities",
        "on_submit": "worldshading.api.work_order_team.update_work_order_state"
    },
    "Work Order": {
        "validate": "worldshading.api.work_order_team.validate_work_order_team",
        "on_update_after_submit": "worldshading.api.work_order_team.validate_work_order_team"
    },
    "Quotation": {
        "validate": [
            "worldshading.overrides.quotation.cleanup_abandoned_packed_items",
            "worldshading.events.production_bom.validate_transaction_bom",
            "worldshading.api.quotation_packed_pricing.apply_quotation_packed_pricing",
            "worldshading.api.business_pricing.set_regular_price_list_rates",
            "worldshading.api.business_pricing.validate_verified_business_price_list",
            "worldshading.api.quotation_discount_details.set_discount_calculation_details",
            "worldshading.api.dynamic_rounding.apply_dynamic_rounding"
        ],
        "after_insert": "worldshading.events.service_visit_link.sync_quotation_link",
        "on_submit": "worldshading.events.service_visit_link.mark_visit_quotation_created",
        "on_update_after_submit": "worldshading.events.service_visit_link.sync_quotation_status_to_visit",
        "on_trash": "worldshading.events.service_visit_link.unlink_quotation_from_visit",
        "before_cancel": "worldshading.events.service_visit_link.unlink_quotation_on_cancel",
    },

    "Sales Order": {
        "validate": [
            "worldshading.overrides.sales_order.validate",
            "worldshading.events.production_bom.validate_transaction_bom",
            "worldshading.api.business_pricing.set_regular_price_list_rates",
            "worldshading.api.business_pricing.validate_verified_business_price_list",
            "worldshading.api.dynamic_rounding.apply_dynamic_rounding"
        ],
        "after_save": "worldshading.overrides.sales_order.custom_after_save",
		"on_update_after_submit": "worldshading.api.dynamic_rounding.sync_dynamic_rounding_after_submit",
        "after_insert": "worldshading.events.service_visit_link.sync_sales_order_link",
        "on_submit": [
            "worldshading.events.service_visit_link.mark_visit_ordered",
            "worldshading.events.production_bom.create_order_specific_boms"
        ],
        "on_trash": "worldshading.events.service_visit_link.unlink_sales_order_from_visit",
        "before_cancel": "worldshading.events.service_visit_link.unlink_sales_order_on_cancel",
    },

    "Sales Invoice": {
        "validate": [
            "worldshading.api.business_pricing.set_regular_price_list_rates",
            "worldshading.api.business_pricing.validate_verified_business_price_list",
            "worldshading.api.dynamic_rounding.apply_dynamic_rounding",
            "worldshading.api.dynamic_rounding.validate_sales_invoice_payment_change"
        ],
        "after_insert": "worldshading.events.service_visit_link.sync_sales_invoice_link",
        "on_submit": "worldshading.events.service_visit_link.mark_visit_invoiced",
        "before_cancel": "worldshading.events.service_visit_link.unlink_sales_invoice_on_cancel",
        "on_update_after_submit": "worldshading.events.apply_credit_balance.apply_credit_simple"
    },

    "Payment Entry": {
        "before_validate": "worldshading.api.cheque_payments.prepare_payment",
        "on_update": "worldshading.api.cheque_payments.sync_payment",
        "on_update_after_submit": "worldshading.api.cheque_payments.sync_payment",
        "on_trash": "worldshading.api.cheque_payments.before_delete",
        "before_update_after_submit": [
            "worldshading.api.purchase_order_urgency.clear_completed_urgency",
            "worldshading.events.payment_entry_balance_snapshot.refresh_invoice_balance_snapshot_after_submit",
            "worldshading.api.cheque_payments.validate_payment"
        ],
        "on_change": "worldshading.api.urgency_notifications.notify_urgency_change",
        "validate": [
            "worldshading.api.purchase_order_urgency.clear_completed_urgency",
            "worldshading.events.payment_entry_contact.set_payment_entry_contact",
            "worldshading.events.payment_entry_balance_snapshot.set_invoice_balance_snapshot",
            "worldshading.api.cheque_payments.validate_payment"
        ],
        "before_submit": [
            "worldshading.events.service_visit_link.validate_payment_entry_service_visit_customer",
            "worldshading.events.payment_request_status.snapshot_related_statuses",
            "worldshading.events.payment_request_status.validate_explicit_allocation"
        ],
        "on_submit": [
            "worldshading.events.service_visit_link.mark_visit_pending_schedule_from_payment",
            "worldshading.events.payment_request_status.synchronize_after_submit"
        ],
        "before_cancel": [
            "worldshading.events.payment_request_status.snapshot_related_statuses",
            "worldshading.events.service_visit_link.unlink_service_visit_payment",
            "worldshading.api.purchase_order_urgency.clear_cancelled_urgency",
            "worldshading.api.cheque_payments.before_cancel"
        ],
        "on_cancel": ["worldshading.events.payment_request_status.synchronize_after_cancel",
                      "worldshading.api.cheque_payments.sync_payment"]
    },
    "Service Visit": {
        "before_insert": "worldshading.worldshading.doctype.service_visit.service_visit.process_webform_customer",
        "after_insert": "worldshading.worldshading.doctype.service_visit.service_visit.merge_webform_reference_images",
        "before_submit": "worldshading.worldshading.doctype.service_visit.service_visit.set_visit_coordinator_on_submit"
    },
    "Journal Entry": {
        "on_trash": ["worldshading.worldshading.doctype.commission_payout.commission_payout.unlink_journal_entry",
                     "worldshading.api.bank_loan_payments.protect_journal_delete"],
        "before_cancel": [
            "worldshading.worldshading.doctype.commission_payout.commission_payout.unlink_journal_entry",
            "worldshading.api.purchase_order_urgency.clear_cancelled_urgency",
            "worldshading.api.bank_loan_payments.before_cancel",
            "worldshading.api.fixed_expense_payments.before_cancel"
        ],
        "validate": ["worldshading.api.purchase_order_urgency.clear_completed_urgency",
                     "worldshading.api.bank_loan_payments.validate_journal",
                     "worldshading.api.fixed_expense_journal.validate_journal"],
        "before_update_after_submit": ["worldshading.api.purchase_order_urgency.clear_completed_urgency",
                                       "worldshading.api.bank_loan_payments.protect_history",
                                       "worldshading.api.fixed_expense_journal.protect_history"],
        "on_change": "worldshading.api.urgency_notifications.notify_urgency_change"
    }
}

# import frappe  

# def override_status_updater():
#     try:
#         from erpnext.controllers import status_updater
#         from worldshading.overrides.custom_status_updater import CustomStatusUpdater
#         status_updater.StatusUpdater = CustomStatusUpdater
#     except Exception as e:
#         frappe.log_error(frappe.get_traceback(), "Failed to override StatusUpdater")

# override_status_updater()



#if migration failed bcs of pickling error, use this no-op function to let old pickles load and comment the patch below
# def override_packing_list(*args, **kwargs):
#     # no-op; exists only to let old pickles load once
#     return None



# Monkey patch make_packing_list
# def override_packing_list():
#     import erpnext.stock.doctype.packed_item.packed_item as original
#     from worldshading.overrides.packed_item import make_packing_list
#     original.make_packing_list = make_packing_list
    

# override_packing_list()  # ✅ Call it directly at load time (not via doc_events)

# BEGIN WS WOOCOMMERCE CONNECTOR
# Add only this feature; preserve existing scripts, handlers and scheduling.
_ws_woo_item_js = doctype_js.get('Item', [])
if isinstance(_ws_woo_item_js, str):
    _ws_woo_item_js = [_ws_woo_item_js]
if 'public/js/woocommerce_item.js' not in _ws_woo_item_js:
    doctype_js['Item'] = _ws_woo_item_js + ['public/js/woocommerce_item.js']
_ws_woo_hooks = {
    'Stock Ledger Entry': {'after_insert': 'changes.stock_changed'},
    'Sales Order': {
        'before_validate': ['document_rules.preserve_woo_total', 'changes.sales_order_changed'],
        'before_update_after_submit': 'document_rules.preserve_woo_total',
        'before_cancel': 'changes.sales_order_changed',
        'on_update_after_submit': 'changes.sales_order_changed'
    },
    'Item Price': {'on_update': 'changes.item_price_changed', 'on_trash': 'changes.item_price_changed'},
    'Item': {'validate': 'item_links.validate_item', 'on_update': 'changes.item_changed'},
    'WS WooCommerce Order': {'before_save': 'events.order_changed'}
}
for _ws_woo_dt, _ws_woo_events in _ws_woo_hooks.items():
    _ws_woo_existing = doc_events.setdefault(_ws_woo_dt, {})
    for _ws_woo_event, _ws_woo_callbacks in _ws_woo_events.items():
        _ws_woo_handlers = _ws_woo_existing.get(_ws_woo_event, [])
        if isinstance(_ws_woo_handlers, str):
            _ws_woo_handlers = [_ws_woo_handlers]
        if isinstance(_ws_woo_callbacks, str):
            _ws_woo_callbacks = [_ws_woo_callbacks]
        for _ws_woo_callback in _ws_woo_callbacks:
            _ws_woo_path = 'worldshading.integration.woocommerce.' + _ws_woo_callback
            if _ws_woo_path not in _ws_woo_handlers:
                _ws_woo_handlers = _ws_woo_handlers + [_ws_woo_path]
        _ws_woo_existing[_ws_woo_event] = _ws_woo_handlers
_ws_woo_installer = 'worldshading.integration.woocommerce.install.after_migrate'
if _ws_woo_installer not in after_migrate:
    after_migrate = after_migrate + [_ws_woo_installer]
_ws_woo_cron = scheduler_events.setdefault('cron', {})
_ws_woo_recovery = 'worldshading.integration.woocommerce.worker.scheduled_recovery'
_ws_woo_jobs = _ws_woo_cron.get('*/10 * * * *', [])
if isinstance(_ws_woo_jobs, str):
    _ws_woo_jobs = [_ws_woo_jobs]
if _ws_woo_recovery not in _ws_woo_jobs:
    _ws_woo_cron['*/10 * * * *'] = _ws_woo_jobs + [_ws_woo_recovery]
# END WS WOOCOMMERCE CONNECTOR
