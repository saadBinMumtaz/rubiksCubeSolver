# One node in the search tree built by BFS
class TreeNode:
    def __init__(self, state, parent=None, move=None):
        self.state = state
        self.parent = parent
        self.move = move
        self.children = []

        # Root starts at depth 0; every child is one move deeper
        if parent is None:
            self.depth = 0
        else:
            self.depth = parent.depth + 1

    # Check if this node is the starting cube state
    def isRoot(self):
        return self.parent is None

    # Create a child node reached by applying move from this node
    def addChild(self, state, move):
        child = TreeNode(state, parent=self, move=move)
        self.children.append(child)
        return child

    # Return all child nodes linked from this node
    def getChildren(self):
        return self.children


if __name__ == "__main__":
    root = TreeNode("START")
    assert root.isRoot()
    assert root.depth == 0
    assert root.move is None
    assert root.getChildren() == []

    childU = root.addChild("AFTER_U", "U")
    childR = root.addChild("AFTER_R", "R")
    assert not childU.isRoot()
    assert childU.parent is root
    assert childU.move == "U"
    assert childU.depth == 1
    assert len(root.getChildren()) == 2

    grandChild = childU.addChild("AFTER_U_R", "R")
    assert grandChild.parent is childU
    assert grandChild.depth == 2
    assert grandChild.move == "R"
    assert childR.getChildren() == []

    print("TreeNode checks OK")
