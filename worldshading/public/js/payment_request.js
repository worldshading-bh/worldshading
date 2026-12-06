frappe.ui.form.on("Payment Request", {
	refresh: function (frm) {
		if (frm.doc.docstatus !== 1 || frm.doc.reference_doctype !== "Quotation" ||
			frm.doc.payment_request_type !== "Inward" || frm.doc.payment_gateway_account ||
			["Requested", "Partially Paid"].indexOf(frm.doc.status) === -1) {
			return;
		}

		frm.add_custom_button(__("Create Payment Entry"), function () {
			frappe.call({
				method: "erpnext.accounts.doctype.payment_request.payment_request.make_payment_entry",
				args: { docname: frm.doc.name },
				freeze: true,
				callback: function (r) {
					if (!r.exc && r.message) {
						frappe.model.sync(r.message);
						frappe.set_route("Form", r.message.doctype, r.message.name);
					}
				}
			});
		}).addClass("btn-primary");
	}
});
