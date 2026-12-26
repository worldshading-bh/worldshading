import types
import unittest
import importlib.util
from pathlib import Path
from unittest.mock import Mock, patch

from adapter_support import adapter
from test_item_links import Doc
from test_linking import Item


class AutomaticLinkPermissionTests(unittest.TestCase):
    def test_scoped_writer_creates_stock_only_link_without_manager(self):
        with adapter('link_persistence') as (writer, frappe, common, unused):
            user = 'integration@example.invalid'
            frappe.session = types.SimpleNamespace(user=user)
            frappe.get_roles = lambda: ['WooCommerce Auto Link']
            settings = {'integration_user':user,'auto_enable_price_sync':0}
            frappe.db.get_single_value.side_effect = lambda doctype,field: settings.get(field)
            frappe.db.get_value.return_value = None
            frappe.db.exists.return_value = False
            frappe.db.sql.return_value = [Doc(modified='2026-11-01 12:00:00')]
            frappe.clear_document_cache = Mock()
            row = Item(enabled=1, sync_stock=1, sync_price=0, clear_sale_price=0,
                       product_id=10, variation_id=0, sku='SKU', sale_uom='Each', insert=Mock(),
                       as_dict=lambda: {'product_id': 10, 'sku': 'SKU'})
            def check_permission(action):
                if action != 'read':
                    raise PermissionError('Item Write is denied')

            item = Item(name='SKU', workflow_state='Draft', stock_uom='Each', uoms=[],
                        ws_woocommerce_links=[row], is_sales_item=1, disabled=0, has_variants=0,
                        check_permission=check_permission)
            document = types.ModuleType('frappe.model.document')
            document.Document = Item
            controller_path = (Path(__file__).resolve().parents[2] /
                'worldshading/worldshading/doctype/ws_woocommerce_item_link/ws_woocommerce_item_link.py')
            with patch.dict('sys.modules', {'frappe.model.document': document}):
                spec = importlib.util.spec_from_file_location('woo_link_controller_under_test', str(controller_path))
                controller = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(controller)
            row = controller.WSWooCommerceItemLink(row)
            item.ws_woocommerce_links = [row]
            frappe.get_doc.side_effect = lambda doctype, *args: item if doctype == 'Item' else Mock()
            row.insert.side_effect = lambda **kwargs: row.validate()
            with patch.object(frappe, 'session', frappe.session):
                writer.persist(item, row, '2026-11-01 12:00:00', automatic=True)
                self.assertEqual(row.target_key, '10:0')
                self.assertEqual(row.parent, 'SKU')
                row.insert.assert_called_once()
                settings['auto_enable_price_sync'] = 1
                row.sync_price = 1
                writer.check_automatic_permission(row, before=None)
                settings['auto_enable_price_sync'] = 0
                with self.assertRaises(PermissionError):
                    row.validate()
                with self.assertRaises(PermissionError):
                    writer.persist(item, row, '2026-11-01 12:00:00')

                for actual_user, roles, sync_price in [
                    ('other@example.invalid', ['WooCommerce Auto Link', 'Purchase User'], 0),
                    (user, ['Purchase User'], 0),
                    (user, ['WooCommerce Auto Link', 'Purchase User'], 1),
                ]:
                    frappe.session.user = actual_user
                    frappe.get_roles = lambda: roles
                    row.sync_price = sync_price
                    with self.assertRaises(PermissionError):
                        writer.persist(item, row, '2026-11-01 12:00:00', automatic=True)
                row.insert.assert_called_once()
