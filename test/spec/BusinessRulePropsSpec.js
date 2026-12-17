import { getBpmnJS } from 'bpmn-js/test/helper';

import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
} from 'bpmn-js-properties-panel';
import { getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import spiffModdleExtension from '../../app/spiffworkflow/moddle/spiffworkflow.json';
import {
  bootstrapPropertiesPanel,
  changeInput,
  expectSelected,
  findEntry,
  findInput,
  findSelect,
  getPropertiesPanel,
} from './helpers';
import extensions from '../../app/spiffworkflow/extensions';

describe('Business Rule Properties Panel', function () {
  const xml = require('./bpmn/diagram.bpmn').default;

  beforeEach(
    bootstrapPropertiesPanel(xml, {
      debounceInput: false,
      additionalModules: [
        BpmnPropertiesPanelModule,
        BpmnPropertiesProviderModule,
        extensions,
      ],
      moddleExtensions: {
        spiffworkflow: spiffModdleExtension,
      },
    })
  );

  const return_files = (event) => {
    event.eventBus.fire('spiff.dmn_files.returned', {
      options: [
        { label: 'Calculate Pizza Price', value: 'Decision_Pizza_Price' },
        { label: 'Viking Availability', value: 'Decision_Vikings' },
        { label: 'Test Decision', value: 'test_decision' },
      ],
    });
  };

  it('should display a dropdown to select from available decision tables', async function () {
    const modeler = getBpmnJS();
    modeler.get('eventBus').once('spiff.dmn_files.requested', return_files);
    expectSelected('business_rule_task');
    // THEN - a properties panel exists with a section for editing that script
    const entry = findEntry(
      'extension_spiffworkflow:CalledDecisionId',
      getPropertiesPanel()
    );
    expect(entry, 'No Entry').to.exist;
    const selectList = findSelect(entry);
    expect(selectList, 'No Select').to.exist;
    modeler.get('eventBus').off('spiff.dmn_files.requested', return_files);
  });

  it('should update the spiffworkflow:calledDecisionId tag when you modify the called decision select box', async function () {
    // IF - a script tag is selected, and you change the script in the properties panel
    const modeler = getBpmnJS();
    modeler.get('eventBus').on('spiff.dmn_files.requested', return_files);
    const businessRuleTask = await expectSelected('business_rule_task');
    const entry = findEntry('extension_CalledDecisionId', getPropertiesPanel());
    const selectList = findSelect(entry);
    changeInput(selectList, 'Decision_Pizza_Price');

    // THEN - the decision id in the BPMN Business object / XML is updated as well.
    const businessObject = getBusinessObject(businessRuleTask);
    expect(businessObject.extensionElements).to.exist;
    const element = businessObject.extensionElements.values[0];
    expect(element.value).to.equal('Decision_Pizza_Price');
    modeler.get('eventBus').off('spiff.dmn_files.requested', return_files);
  });

  it('should load up the xml and the value for the called decision should match the xml', async function () {
    const modeler = getBpmnJS();
    modeler.get('eventBus').on('spiff.dmn_files.requested', return_files);
    const businessRuleTask = await expectSelected('business_rule_task');
    const entry = findEntry('extension_CalledDecisionId', getPropertiesPanel());
    const selectList = findSelect(entry);
    expect(selectList.value, 'initial value is wrong').to.equal(
      'test_decision'
    );

    const businessObject = getBusinessObject(businessRuleTask);
    expect(businessObject.extensionElements).to.exist;
    const element = businessObject.extensionElements.values[0];
    expect(element.value).to.equal('test_decision');
    modeler.get('eventBus').off('spiff.dmn_files.requested', return_files);
  });

  const resultVariable = () =>
    findEntry('extension_spiffworkflow:ResultVariable', getPropertiesPanel());
  const saved = async () => (await getBpmnJS().saveXML()).xml;

  it('should set and clear the result variable of a FEEL decision', async function () {
    await expectSelected('business_rule_task');
    const entry = resultVariable();
    expect(entry, 'No Entry').to.exist;
    const input = findInput('text', entry);
    expect(input.value).to.equal('');

    changeInput(input, 'group_result');
    expect(await saved()).to.contain(
      '<spiffworkflow:resultVariable>group_result</spiffworkflow:resultVariable>'
    );

    // An empty element would be rejected, so clearing the field removes it.
    changeInput(findInput('text', resultVariable()), '');
    expect(await saved()).not.to.contain('resultVariable');
    expect(await saved()).to.contain(
      '<spiffworkflow:calledDecisionId>test_decision</spiffworkflow:calledDecisionId>'
    );

    getBpmnJS().get('commandStack').undo();
    expect(await saved()).to.contain(
      '<spiffworkflow:resultVariable>group_result</spiffworkflow:resultVariable>'
    );
  });

  it('should not write a result variable the backend would reject', async function () {
    await expectSelected('business_rule_task');
    for (const value of ['1st', 'with space', 'null', ' padded ']) {
      changeInput(findInput('text', resultVariable()), value);
      expect(await saved(), value).not.to.contain('resultVariable');
      expect(
        resultVariable().querySelector('.bio-properties-panel-error'),
        value
      ).to.exist;
    }
  });

  it('should undo setting and renaming the result variable', async function () {
    await expectSelected('business_rule_task');
    const commandStack = getBpmnJS().get('commandStack');
    const decision =
      '<spiffworkflow:calledDecisionId>test_decision</spiffworkflow:calledDecisionId>';

    changeInput(findInput('text', resultVariable()), 'group_result');
    changeInput(findInput('text', resultVariable()), 'other_result');
    expect(await saved()).to.contain(
      '<spiffworkflow:resultVariable>other_result</spiffworkflow:resultVariable>'
    );

    commandStack.undo();
    expect(await saved()).to.contain(
      '<spiffworkflow:resultVariable>group_result</spiffworkflow:resultVariable>'
    );
    commandStack.undo();
    expect(await saved()).not.to.contain('resultVariable');
    expect(await saved()).to.contain(decision);

    commandStack.redo();
    expect(await saved()).to.contain(
      '<spiffworkflow:resultVariable>group_result</spiffworkflow:resultVariable>'
    );
  });

  it('should clear the result variable on whitespace-only input', async function () {
    await expectSelected('business_rule_task');
    changeInput(findInput('text', resultVariable()), 'group_result');
    changeInput(findInput('text', resultVariable()), '   ');
    expect(await saved()).not.to.contain('resultVariable');
    expect(resultVariable().querySelector('.bio-properties-panel-error')).not.to
      .exist;
  });
});
