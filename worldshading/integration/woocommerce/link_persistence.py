"""Persist connector configuration without invoking unrelated Item save hooks."""
import json
import frappe
from frappe.utils import get_datetime, now_datetime
from .common import SETTINGS
from .item_links import AUTO_LINK_ROLE, TABLE, CONFIG_FIELDS, validate_item


def check_automatic_permission(row, before):
    roles = frappe.get_roles()
    if (AUTO_LINK_ROLE not in roles
            or frappe.session.user != frappe.db.get_single_value(SETTINGS, 'integration_user')):
        frappe.throw('Automatic WooCommerce linking requires the configured integration user and WooCommerce Auto Link role',
                     frappe.PermissionError)
    if before is not None or not row.get('enabled') or not row.get('sync_stock') or row.get('clear_sale_price'):
        frappe.throw('Automatic WooCommerce linking can only create active stock links and cannot clear sale prices', frappe.PermissionError)
    if row.get('sync_price') and str(frappe.db.get_single_value(SETTINGS,'auto_enable_price_sync')) != '1':
        frappe.throw('Automatic price linking requires the Settings opt-in', frappe.PermissionError)


def persist(item, row, expected_modified, before=None, automatic=False):
    """Caller owns target lock; SQL Item lock serializes sibling mapping edits.

    The background job can create one mapping row with Item Read. Manual
    linking still requires Item Write and the child controller's manager gate.
    A Version records only the changed mapping. Images, prices and other children
    are never passed through Item.validate or written back to the database.
    The caller commits this together with its state marker/log, or rolls it back.
    """
    if automatic:
        check_automatic_permission(row, before)
    item.check_permission('read' if automatic else 'write')
    stored=frappe.db.sql('SELECT modified FROM `tabItem` WHERE name=%s FOR UPDATE',(item.name,),as_dict=True)
    if not stored or not expected_modified or get_datetime(stored[0].modified)!=get_datetime(expected_modified):
        raise ValueError('The Item changed; reload it before saving this link')
    row.set('parent',item.name);row.set('parenttype','Item');row.set('parentfield',TABLE)
    row.set('idx',next(i for i,r in enumerate(item.get(TABLE),1) if r is row))
    previous_row = getattr(frappe.flags, 'ws_woo_automatic_row', None)
    if automatic:
        frappe.flags.ws_woo_automatic_row = row
    try:
        validate_item(item)
        if before is None:
            row.insert(ignore_permissions=True)
            data=dict(added=[[TABLE,row.as_dict()]])
        else:
            row.save(ignore_permissions=True)
            changes=[[key,before.get(key),row.get(key)] for key in CONFIG_FIELDS if before.get(key)!=row.get(key)]
            data=dict(row_changed=[[TABLE,row.idx,row.name,changes]])
    finally:
        if automatic:
            frappe.flags.ws_woo_automatic_row = previous_row
    changed=now_datetime()
    frappe.db.set_value('Item',item.name,dict(modified=changed,modified_by=frappe.session.user),update_modified=False)
    frappe.get_doc(dict(doctype='Version',ref_doctype='Item',docname=item.name,
                        data=json.dumps(data,default=str))).insert(ignore_permissions=True)
    item.set('modified',changed)
    frappe.clear_document_cache('Item',item.name)
    return str(changed)
